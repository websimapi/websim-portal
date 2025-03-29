import * as THREE from 'three';

let startPortalActivationTimer = null;
let activeStartPortalId = null; // Track which start portal timer is for
let isNearExitPortalMap = new Map(); // Track proximity per exit portal ID
let preloadFrame = null;

/**
 * Builds the URL for the next page, forwarding parameters as configured.
 * @param {object} portalConfig - The configuration of the target portal.
 * @param {string} targetUrlBase - The base URL to redirect to (can be targetUrlBase or refUrl).
 * @param {object} playerConfig - Current player config (for default color).
 * @returns {string} The fully constructed URL with parameters.
 */
function buildNextPageUrl(portalConfig, targetUrlBase, playerConfig) {
    const currentParams = new URLSearchParams(window.location.search);
    const newParams = new URLSearchParams();

    // Always add 'portal=true' to indicate arrival via portal
    newParams.append('portal', 'true');

    // Add 'ref' pointing back to the current world for the start portal on the other side
    // Use window.location.origin + window.location.pathname for a clean base URL
    const currentBaseUrl = window.location.origin + window.location.pathname;
    newParams.append('ref', currentBaseUrl);

    // Get username and color from current URL or defaults
    const selfUsername = currentParams.get('username') || 'Pilot' + Math.floor(Math.random() * 1000); // Default username + random num
    // Convert playerConfig color (decimal) to hex string for URL
    const defaultColorString = '#' + (playerConfig?.color || 0xffffff).toString(16).padStart(6, '0');
    const playerColor = currentParams.get('color') || defaultColorString;

    newParams.append('username', selfUsername);
    newParams.append('color', playerColor);

    // Forward specific parameters from the portal's config
    if (portalConfig.queryParamsToForward && Array.isArray(portalConfig.queryParamsToForward)) {
        for (const key of portalConfig.queryParamsToForward) {
            if (currentParams.has(key) && !newParams.has(key)) { // Avoid duplicates
                newParams.append(key, currentParams.get(key));
            }
        }
    }

    // Forward all other parameters if configured
    if (portalConfig.forwardAllOtherParams) {
        for (const [key, value] of currentParams) {
            // Don't forward keys already handled or internal keys like 'portal', 'ref'
            const handledKeys = ['portal', 'ref', 'username', 'color', ...(portalConfig.queryParamsToForward || [])];
            if (!handledKeys.includes(key)) {
                newParams.append(key, value);
            }
        }
    }

    const paramString = newParams.toString();
    let finalUrl = targetUrlBase;

    // Ensure targetUrlBase has a protocol
    if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
        finalUrl = 'https://' + finalUrl; // Default to https
    }

    // Append params, handling existing query strings in targetUrlBase if any
    const separator = finalUrl.includes('?') ? '&' : '?';
    return finalUrl + (paramString ? separator + paramString : '');
}

/**
 * Preloads the target URL in a hidden iframe.
 * @param {string} url - The URL to preload.
 */
function preloadUrl(url) {
    // Only preload if not already preloading this exact URL
    if (preloadFrame && preloadFrame.src === url) {
        // console.log("Already preloading:", url);
        return;
    }
    if (!preloadFrame && !document.getElementById('preloadFrame')) {
        console.log("Preloading URL:", url);
        try {
            const iframe = document.createElement('iframe');
            iframe.id = 'preloadFrame';
            iframe.style.position = 'absolute';
            iframe.style.width = '1px';
            iframe.style.height = '1px';
            iframe.style.opacity = '0.01';
            iframe.style.pointerEvents = 'none';
            iframe.style.left = '-10px'; // Position off-screen
            iframe.style.top = '-10px';
            iframe.setAttribute('aria-hidden', 'true'); // Accessibility hint
            iframe.sandbox = "allow-scripts allow-same-origin"; // Restrict iframe capabilities slightly

            iframe.src = url;
            iframe.onerror = (error) => {
                console.error("Failed to preload URL (iframe error):", url, error);
                if (iframe.parentNode) {
                    iframe.remove();
                }
                preloadFrame = null; // Allow retrying later if needed
            };
            iframe.onload = () => {
                console.log("Preload iframe loaded for:", url);
                // Keep the frame loaded
            };

            document.body.appendChild(iframe);
            preloadFrame = iframe; // Store reference
        } catch (error) {
            console.error("Error creating preload iframe:", error);
            preloadFrame = null;
        }
    } else if (preloadFrame && preloadFrame.src !== url) {
        // If already preloading something else, update the src
        console.log("Updating preload URL to:", url);
        try {
            preloadFrame.src = url; // Attempt to update source
        } catch (e) {
            console.error("Error updating preload frame src:", e);
            // If updating fails (e.g., cross-origin issues after initial load), remove and recreate
            if (preloadFrame.parentNode) preloadFrame.remove();
            preloadFrame = null;
            preloadUrl(url); // Try creating a new one
        }
    }
}

/**
 * Redirects the browser to the target URL.
 * @param {string} url - The URL to redirect to.
 * @param {number} delay - Delay in milliseconds before redirecting.
 */
function redirect(url, delay = 0) {
    console.log(`Initiating redirect to: ${url} with delay: ${delay}ms`);

    // Clear any pending start portal timer immediately
    if (startPortalActivationTimer !== null) {
        clearTimeout(startPortalActivationTimer);
        startPortalActivationTimer = null;
        activeStartPortalId = null;
        console.log("Cleared start portal timer due to redirection trigger.");
    }
    // Remove preload iframe just before potential redirect
    if (preloadFrame) {
        preloadFrame.remove();
        preloadFrame = null;
        console.log("Removed preload frame before redirect.");
    }

    // Prevent further activation checks after initiating redirect
    isNearExitPortalMap.clear(); // Clear proximity tracking for all exit portals

    if (delay > 0) {
        setTimeout(() => {
            console.log(`Executing delayed redirect NOW to: ${url}`);
            window.location.href = url;
        }, delay);
    } else {
        console.log(`Executing immediate redirect NOW to: ${url}`);
        window.location.href = url;
    }
}

/**
 * Checks player proximity to portals, handling activation logic.
 * @param {THREE.Mesh} player - The player mesh.
 * @param {Array<THREE.Group>} portalObjects - Array of active portal THREE.Group objects in the scene.
 * @param {boolean} isStartPortalActiveSession - Flag indicating if the current session was initiated via a portal link ('?portal=true').
 * @param {object} playerConfig - Player configuration object.
 */
export function checkPortalActivation(player, portalObjects, isStartPortalActiveSession, playerConfig) {
    if (!player || portalObjects.length === 0) return;

    const playerPosition = player.position.clone();
    let foundNearbyStartPortal = false; // Track if we are near *any* valid start portal this frame

    portalObjects.forEach(portalGroup => {
        if (!portalGroup.userData || !portalGroup.userData.config) return; // Skip if no config attached

        const portalConfig = portalGroup.userData.config;
        const portalId = portalConfig.id;
        const isStartPortalType = !portalConfig.targetUrlBase; // Portal type defined by lack of targetUrlBase

        // Get world position of the portal center
        const portalPosition = new THREE.Vector3();
        portalGroup.getWorldPosition(portalPosition);

        const distance = playerPosition.distanceTo(portalPosition);
        /* @tweakable Distance threshold for triggering portal proximity effects/activation */
        const activationDistance = portalConfig.activationDistance;

        // --- Handle Start Portals ---
        // Activate only if this session started via a portal link AND this portal is a start type AND has a refUrl
        if (isStartPortalActiveSession && isStartPortalType && portalConfig.refUrl) {
            if (distance < activationDistance) {
                foundNearbyStartPortal = true; // Player is near a valid start portal
                activeStartPortalId = portalId; // Remember which one we are near

                if (startPortalActivationTimer === null) {
                    console.log(`Near active start portal (${portalId}), starting activation timer (${portalConfig.activationDelay}ms)...`);
                    /* @tweakable Delay in ms before activating START portal after proximity */
                    const activationDelay = portalConfig.activationDelay;
                    startPortalActivationTimer = setTimeout(() => {
                        console.log(`Activating start portal (${portalId}). Redirecting to ref: ${portalConfig.refUrl}`);
                        const finalUrl = buildNextPageUrl(portalConfig, portalConfig.refUrl, playerConfig); // Build URL using refUrl as base
                        redirect(finalUrl, 0); // Redirect immediately after timer
                        // Timer state is cleared within redirect()
                    }, activationDelay);
                }
            }
            // Note: We handle the case where the player moves away *after* checking all portals
        }
        // --- Handle Exit Portals ---
        else if (!isStartPortalType && portalConfig.targetUrlBase) {
            /* @tweakable Distance threshold for preloading exit portals */
            const preloadDistance = activationDistance * 1.5; // Preload a bit further out
            const isCurrentlyNear = isNearExitPortalMap.get(portalId);

            if (distance < preloadDistance) {
                const targetUrl = buildNextPageUrl(portalConfig, portalConfig.targetUrlBase, playerConfig);
                if (!isCurrentlyNear) {
                    isNearExitPortalMap.set(portalId, true);
                    console.log(`Near exit portal (${portalId}), preloading: ${targetUrl}`);
                    preloadUrl(targetUrl); // Preload when getting close
                }

                // Check for activation distance
                if (distance < activationDistance) {
                    /* @tweakable Delay in ms before redirecting via EXIT portal after activation */
                    const redirectionDelay = portalConfig.redirectionDelay;
                    console.log(`Activating exit portal (${portalId}). Redirecting in ${redirectionDelay}ms...`);
                    redirect(targetUrl, redirectionDelay); // Redirect initiated, function handles state cleanup
                    return; // Exit loop early as we are redirecting
                }
            } else {
                // Player moved away from preload distance
                if (isCurrentlyNear) {
                    console.log(`Moved away from exit portal (${portalId}).`);
                    isNearExitPortalMap.delete(portalId);
                    // Optional: Could cancel preload here if needed, but might interfere with other nearby portals.
                    // Preload frame removal is handled globally by redirect().
                }
            }
        }
    });

    // --- Start Portal Timer Cancellation ---
    // If this session requires start portal activation, but we are no longer near the *specific* start portal
    // that triggered the timer (or any valid start portal), cancel the timer.
    if (isStartPortalActiveSession && startPortalActivationTimer !== null) {
        if (!foundNearbyStartPortal || (activeStartPortalId && !portalObjects.some(p => p.userData?.portalId === activeStartPortalId))) {
            console.log(`Moved away from active start portal (${activeStartPortalId || 'unknown'}), cancelling timer.`);
            clearTimeout(startPortalActivationTimer);
            startPortalActivationTimer = null;
            activeStartPortalId = null;
        }
    }
}
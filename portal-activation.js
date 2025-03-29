import * as THREE from 'three';

let startPortalActivationTimer = null;
let isNearExitPortalMap = new Map(); // Track proximity per portal ID
let preloadFrame = null;

/**
 * Builds the URL for the next page, forwarding parameters as configured.
 * @param {object} portalConfig - The configuration of the target portal.
 * @param {string} targetUrlBase - The base URL to redirect to.
 * @param {object} playerConfig - Current player config (for default color).
 * @returns {string} The fully constructed URL with parameters.
 */
function buildNextPageUrl(portalConfig, targetUrlBase, playerConfig) {
    const currentParams = new URLSearchParams(window.location.search);
    const newParams = new URLSearchParams();

    // Always add 'portal=true' to indicate arrival via portal
    newParams.append('portal', 'true');

    // Add 'ref' pointing back to the current world for the start portal on the other side
    const currentUrl = window.location.origin + window.location.pathname; // Basic URL without params
    newParams.append('ref', currentUrl);

    // Get username and color from current URL or defaults
    const selfUsername = currentParams.get('username') || 'Pilot'; // Default username
    const defaultColorString = '#' + (playerConfig?.color || 0xffffff).toString(16).padStart(6, '0');
    const playerColor = currentParams.get('color') || defaultColorString;

    newParams.append('username', selfUsername);
    newParams.append('color', playerColor);

    // Forward specific parameters from the portal's config
    if (portalConfig.queryParamsToForward) {
        for (const key of portalConfig.queryParamsToForward) {
            if (currentParams.has(key) && !newParams.has(key)) { // Avoid duplicates
                newParams.append(key, currentParams.get(key));
            }
        }
    }

    // Forward all other parameters if configured
    if (portalConfig.forwardAllOtherParams) {
        for (const [key, value] of currentParams) {
            // Don't forward keys already handled or internal keys
            if (!newParams.has(key) && key !== 'portal' && key !== 'ref') {
                newParams.append(key, value);
            }
        }
    }

    const paramString = newParams.toString();
    let finalUrl = targetUrlBase;
    // Ensure base URL doesn't end with '/' if params exist
    if (finalUrl.endsWith('/') && paramString) {
        finalUrl = finalUrl.slice(0, -1);
    }
    const separator = finalUrl.includes('?') ? '&' : '?';
    return finalUrl + (paramString ? separator + paramString : '');
}


/**
 * Preloads the target URL in a hidden iframe.
 * @param {string} url - The URL to preload.
 */
function preloadUrl(url) {
     if (!preloadFrame && !document.getElementById('preloadFrame')) {
        console.log("Preloading URL:", url);
        try {
            const iframe = document.createElement('iframe');
            iframe.id = 'preloadFrame';
            // Basic styling to hide it effectively
            iframe.style.position = 'absolute';
            iframe.style.width = '1px';
            iframe.style.height = '1px';
            iframe.style.opacity = '0.01';
            iframe.style.pointerEvents = 'none';
            iframe.style.left = '-10px'; // Position off-screen
            iframe.style.top = '-10px';
            iframe.setAttribute('aria-hidden', 'true'); // Accessibility hint

            iframe.src = url;
            iframe.onerror = () => {
                console.error("Failed to preload URL (iframe error):", url);
                 if(iframe.parentNode) { // Check if it's still in the DOM
                    iframe.remove(); 
                 }
                preloadFrame = null; // Allow retrying later if needed
            };
            iframe.onload = () => {
                console.log("Preload iframe loaded for:", url);
                // Optional: Keep the frame loaded for faster transition,
                // or remove it after load if just warming up the connection matters.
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
         preloadFrame.src = url;
    }
}

/**
 * Redirects the browser to the target URL.
 * @param {string} url - The URL to redirect to.
 * @param {number} delay - Delay in milliseconds before redirecting.
 */
function redirect(url, delay = 0) {
    console.log(`Redirecting to: ${url} with delay: ${delay}ms`);

    // Clear any pending start portal timer
    if (startPortalActivationTimer !== null) {
        clearTimeout(startPortalActivationTimer);
        startPortalActivationTimer = null;
        console.log("Cleared start portal timer due to redirection.");
    }
    // Remove preload iframe immediately before redirecting
    if (preloadFrame) {
        preloadFrame.remove();
        preloadFrame = null;
         console.log("Removed preload frame.");
    }

    if (delay > 0) {
        setTimeout(() => {
            window.location.href = url;
        }, delay);
    } else {
        window.location.href = url;
    }
     // Prevent further activation checks after initiating redirect
     isNearExitPortalMap.clear();
}

/**
 * Checks player proximity and collision with portals, handling activation logic.
 * @param {THREE.Mesh} player - The player mesh.
 * @param {Array<THREE.Group>} portalObjects - Array of active portal THREE.Group objects in the scene.
 * @param {boolean} isStartPortalActive - Flag indicating if the initial start portal ('?portal' param) is enabled.
 * @param {object} playerConfig - Player configuration object.
 */
export function checkPortalActivation(player, portalObjects, isStartPortalActive, playerConfig) {
    if (!player) return;

    player.updateMatrixWorld(); // Ensure player matrix is up-to-date
    const playerBox = new THREE.Box3().setFromObject(player); // Get player bounding box
    const playerCenter = player.position.clone();

    let activeStartPortalConfig = null; // Config of the start portal the player might activate

    portalObjects.forEach(portalGroup => {
        if (!portalGroup.userData || !portalGroup.userData.config) return; // Skip if no config attached

        const portalConfig = portalGroup.userData.config;
        const portalId = portalConfig.id;
        const isStart = !portalConfig.targetUrlBase; // It's a start portal if no targetUrlBase

        portalGroup.updateMatrixWorld(true); // Ensure portal matrix is up-to-date
        const portalCenter = portalGroup.position.clone();
        const distance = playerCenter.distanceTo(portalCenter);

        if (distance < portalConfig.activationDistance) {
            // --- Handle Start Portals ---
            if (isStart && isStartPortalActive && portalConfig.refUrl) {
                // Only activate the designated start portal for the current session
                // This logic assumes only one start portal is 'active' per session based on the '?portal' param
                 activeStartPortalConfig = portalConfig; // Mark this as the potentially activating start portal
                if (startPortalActivationTimer === null) {
                    console.log(`Near active start portal (${portalId}), starting activation timer (${portalConfig.activationDelay}ms)...`);
                    startPortalActivationTimer = setTimeout(() => {
                        console.log(`Activating start portal (${portalId}). Redirecting to ref: ${portalConfig.refUrl}`);
                        let url = portalConfig.refUrl;
                         if (!url.startsWith('http://') && !url.startsWith('https://')) {
                            url = 'https://' + url; // Ensure protocol
                         }
                        // Build URL, but the target is the refUrl, and we add *our* current query params
                        const finalUrl = buildNextPageUrl(portalConfig, url, playerConfig); // Reuse build logic, target is refUrl
                        redirect(finalUrl, 0); // Redirect immediately after timer
                        startPortalActivationTimer = null; // Reset timer state
                    }, portalConfig.activationDelay);
                }
            }
            // --- Handle Exit Portals ---
            else if (!isStart && portalConfig.targetUrlBase) {
                const isNear = isNearExitPortalMap.get(portalId);
                const targetUrl = buildNextPageUrl(portalConfig, portalConfig.targetUrlBase, playerConfig);

                if (!isNear) {
                    isNearExitPortalMap.set(portalId, true);
                    console.log(`Near exit portal (${portalId}), preloading: ${targetUrl}`);
                    preloadUrl(targetUrl); // Preload when getting close
                }

                // Check for collision activation if required
                const shouldActivate = !portalConfig.collisionActivation || playerBox.intersectsBox(new THREE.Box3().setFromObject(portalGroup));

                if (shouldActivate) {
                    console.log(`Activating exit portal (${portalId}).`);
                    redirect(targetUrl, portalConfig.redirectionDelay);
                }
            }
        } else {
            // Player moved away from this portal
             if (isStart && isStartPortalActive && startPortalActivationTimer !== null && activeStartPortalConfig?.id === portalId) {
                 // If the player moves away from the *specific* start portal that triggered the timer
                console.log(`Moved away from active start portal (${portalId}), cancelling timer.`);
                clearTimeout(startPortalActivationTimer);
                startPortalActivationTimer = null;
                activeStartPortalConfig = null; // Clear the active config
            } else if (!isStart) {
                 const wasNear = isNearExitPortalMap.get(portalId);
                 if (wasNear) {
                     console.log(`Moved away from exit portal (${portalId}).`);
                     isNearExitPortalMap.delete(portalId);
                     // Optional: Remove preload frame if no other portals are being preloaded
                     // This check might be complex if multiple portals are nearby.
                     // For simplicity, we'll let the redirect function handle frame removal.
                 }
            }
        }
    });

     // If player moved away from *all* start portals (or the active one), ensure timer is cleared
     if (isStartPortalActive && startPortalActivationTimer !== null && activeStartPortalConfig === null) {
         console.log("Player moved away from all potential start portals, cancelling timer.");
         clearTimeout(startPortalActivationTimer);
         startPortalActivationTimer = null;
     }
}
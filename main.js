import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { initPlayer } from './player-controls.js';
import {
    initPortalManager, getPortals, animateAllPortals, getPortalDataById
} from './portal-manager.js';
import {
    playerConfig,
    SPAWN_POINT_X, SPAWN_POINT_Y, SPAWN_POINT_Z, SPAWN_OFFSET_Z,
    sceneBackgroundColor, fogColor, fogDensity,
    ambientLightColor, ambientLightIntensity,
    directionalLightColor, directionalLightIntensity, directionalLightPosition,
    groundColor, groundSize,
    cameraVerticalOffset, cameraDistanceOffset, cameraFov, cameraNear, cameraFar,
    controlsDampingFactor,
    cameraFollowLerpFactor,
    defaultPortalInteraction
} from './config.js';

let scene, camera, renderer, player, clock, controls, ground;
let entryPortalActivationTimer = null;
let preloadFrame = null;
let isNearPortalId = null;
let updatePlayerMovement; // Function to update player movement from player-controls.js

const desiredCameraOffset = new THREE.Vector3(0, cameraVerticalOffset, cameraDistanceOffset);

// Helper function to wait for portal data
async function waitForPortalData(portalId, timeoutMs = 3000) {
    console.log(`[Main] Waiting for portal data (ID: ${portalId}, Timeout: ${timeoutMs}ms)...`);
    const startTime = Date.now();
    while (Date.now() - startTime < timeoutMs) {
        const portalData = getPortalDataById(portalId);
        if (portalData) {
            console.log(`[Main] Portal data found for ID: ${portalId}`);
            return portalData;
        }
        // Wait a short interval before checking again
        await new Promise(resolve => setTimeout(resolve, 150)); // Check ~6 times/sec
    }
    console.log(`[Main] Timeout reached waiting for portal data (ID: ${portalId})`);
    return null; // Timeout reached
}


async function init() {
    console.log("[Main] Initializing scene...");
    scene = new THREE.Scene();
    scene.background = new THREE.Color(sceneBackgroundColor);
    const enableFog = true; /* @tweakable Enable/disable fog */
    if (enableFog) {
        scene.fog = new THREE.FogExp2(fogColor, fogDensity);
    }

    camera = new THREE.PerspectiveCamera(cameraFov, window.innerWidth / window.innerHeight, cameraNear, cameraFar);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(renderer.domElement);

    clock = new THREE.Clock();

    // --- Lighting ---
    const ambientLight = new THREE.AmbientLight(ambientLightColor, ambientLightIntensity);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(directionalLightColor, directionalLightIntensity);
    directionalLight.position.copy(directionalLightPosition);
    scene.add(directionalLight);

    // --- Ground ---
    const groundGeometry = new THREE.PlaneGeometry(groundSize, groundSize);
    const groundMaterial = new THREE.MeshStandardMaterial({ color: groundColor, side: THREE.DoubleSide });
    ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2; // Rotate flat
    ground.position.y = 0; // Position slightly below origin if needed
    scene.add(ground);

    // --- Initialize Portal Manager ---
    // This needs to happen before we try to spawn the player near a portal
    await initPortalManager(scene);
    console.log("[Main] Portal Manager initialized.");

    // --- Determine Player Spawn ---
    const urlParams = new URLSearchParams(window.location.search);
    const entryPortalId = urlParams.get('entryPortalId');
    let initialPlayerPosition = new THREE.Vector3(SPAWN_POINT_X, SPAWN_POINT_Y, SPAWN_POINT_Z);
    let playerSpawnedAtPortal = false;
    let initialPlayerRotationY = Math.PI; // Default facing forward (-Z)

    if (entryPortalId) {
        console.log(`[Main] Attempting to spawn player near entry portal ID: ${entryPortalId}`);
        // Wait for the specific portal data to become available via the manager
        const entryPortalData = await waitForPortalData(entryPortalId, 5000); // Wait up to 5 seconds

        if (entryPortalData) {
            console.log("[Main] Entry portal found, spawning player nearby.");
            const portalPos = new THREE.Vector3(entryPortalData.position.x, entryPortalData.position.y, entryPortalData.position.z);
            // Use the portal's rotation (convert degrees to radians if stored in degrees)
             const portalRot = new THREE.Euler(
                THREE.MathUtils.degToRad(entryPortalData.rotation?.x ?? 0),
                THREE.MathUtils.degToRad(entryPortalData.rotation?.y ?? 0),
                THREE.MathUtils.degToRad(entryPortalData.rotation?.z ?? 0),
                'YXZ' // Common order for world rotations
            );


            // Calculate spawn offset relative to portal orientation
            const spawnOffset = new THREE.Vector3(0, 0, SPAWN_OFFSET_Z); // Offset in front of portal (local Z)
            spawnOffset.applyEuler(portalRot); // Rotate offset to match portal's world rotation

            // Calculate final spawn position
            const spawnPos = portalPos.clone().add(spawnOffset);

            // Ensure spawn position is above minimum altitude
            const spawnY = Math.max(spawnPos.y, playerConfig.minAltitude);
            initialPlayerPosition.set(spawnPos.x, spawnY, spawnPos.z);

            // Make player face away from the portal center initially
             const lookAtTarget = portalPos.clone();
             const tempPlayerPos = initialPlayerPosition.clone();
             // Calculate rotation needed to look away from portal center
             const directionToPortal = lookAtTarget.sub(tempPlayerPos).normalize();
             const lookAwayDirection = directionToPortal.negate();
             initialPlayerRotationY = Math.atan2(lookAwayDirection.x, lookAwayDirection.z);


            playerSpawnedAtPortal = true;
            console.log(`[Main] Player spawning at: ${initialPlayerPosition.x.toFixed(2)}, ${initialPlayerPosition.y.toFixed(2)}, ${initialPlayerPosition.z.toFixed(2)} facing away from portal ${entryPortalId}`);

        } else {
            console.warn(`[Main] Entry portal ID ${entryPortalId} specified, but portal not found after timeout. Spawning at default location.`);
            initialPlayerPosition.set(SPAWN_POINT_X, SPAWN_POINT_Y, SPAWN_POINT_Z);
            initialPlayerRotationY = Math.PI;
        }
    } else {
         console.log("[Main] No entry portal specified. Spawning at default location.");
         initialPlayerPosition.set(SPAWN_POINT_X, SPAWN_POINT_Y, SPAWN_POINT_Z);
         initialPlayerRotationY = Math.PI;
    }

    // --- Player Color ---
    const playerColorHex = urlParams.get('color');
    let finalPlayerColor = playerConfig.color;
    if (playerColorHex) {
        try {
            const colorStr = playerColorHex.startsWith('#') ? playerColorHex : `#${playerColorHex}`;
            const parsedColor = new THREE.Color(colorStr).getHex();
            finalPlayerColor = parsedColor;
            console.log(`[Main] Using player color from URL: ${colorStr}`);
        } catch (e) {
            console.warn(`[Main] Invalid color parameter: ${playerColorHex}. Using default.`, e);
        }
    }
    const playerRuntimeConfig = { ...playerConfig, color: finalPlayerColor };

    // --- Initialize Player ---
    const playerControlData = initPlayer(scene, playerRuntimeConfig, initialPlayerPosition);
    player = playerControlData.player;
    updatePlayerMovement = playerControlData.updatePlayerMovement; // Get the update function
    player.rotation.y = initialPlayerRotationY; // Apply calculated initial rotation
    console.log("[Main] Player initialized.");


    // --- Camera Setup ---
    const rotatedOffset = desiredCameraOffset.clone().applyQuaternion(player.quaternion);
    const initialCameraPosition = player.position.clone().add(rotatedOffset);
    camera.position.copy(initialCameraPosition);
    camera.lookAt(player.position);

    // --- Controls ---
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(player.position);
    controls.enablePan = false; // Usually disable pan for third-person follow cam
    controls.enableDamping = true;
    controls.dampingFactor = controlsDampingFactor;
    controls.autoRotate = false;
    controls.update();
    console.log("[Main] Controls initialized.");

    // --- Event Listeners ---
    window.addEventListener('resize', onWindowResize, false);

    console.log("[Main] Initialization complete. Starting animation loop.");
    animate();
}

function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    const elapsedTime = clock.getElapsedTime();

    // --- Update Player ---
    if (updatePlayerMovement && player) {
        updatePlayerMovement(delta, elapsedTime, camera); // Pass delta and time
    }

    // --- Update Ground Position (Infinite effect) ---
    if (player && ground) {
        ground.position.x = player.position.x;
        ground.position.z = player.position.z;
        // ground.position.y = -0.01; // Keep slightly below player origin
    }

    // --- Update Camera ---
    if (controls && player) {
        // Calculate desired camera position based on player's current rotation
        const rotatedOffset = desiredCameraOffset.clone().applyQuaternion(player.quaternion);
        const targetPosition = player.position.clone().add(rotatedOffset);

        // Smoothly interpolate camera position and target
        camera.position.lerp(targetPosition, cameraFollowLerpFactor);
        controls.target.lerp(player.position, cameraFollowLerpFactor);

        controls.update(); // Apply damping and update controls
    }

    // --- Animate Portals ---
    animateAllPortals(elapsedTime, delta);

    // --- Portal Interaction Check ---
    if (player) {
        player.updateMatrixWorld(); // Ensure player matrix is up-to-date
        // It's generally more efficient to use a sphere or simplified box for the player check
        const playerCenter = player.position.clone();
        // Optional: Create a bounding box for player if needed for intersection
        // const playerBox = new THREE.Box3().setFromObject(player); // Can be expensive

        const allPortals = getPortals(); // Get current portals from manager
        const urlParams = new URLSearchParams(window.location.search);
        const currentEntryPortalId = urlParams.get('entryPortalId');
        let foundNearPortalThisFrame = false;
        let nearestExitPortalDist = Infinity;
        let nearestExitPortalId = null;

        allPortals.forEach((portalInfo, portalId) => {
            if (!portalInfo || !portalInfo.group || !portalInfo.data || !portalInfo.box) {
                console.warn(`[Main] Invalid portal info in activePortals for ID: ${portalId}`);
                return; // Skip invalid portal data
            }
            const portalData = portalInfo.data;
            const portalGroup = portalInfo.group;
            const portalBox = portalInfo.box; // Use the pre-calculated box
            const portalCenter = portalGroup.position.clone();

            // Merge default and specific interaction settings
            const interactionConfig = {
                ...defaultPortalInteraction,
                ...(portalData.interaction ?? {})
            };

            const distanceToPortal = playerCenter.distanceTo(portalCenter);
             const activationDist = interactionConfig.activationDistance;

            // --- Exit Portal Logic (has targetUrl) ---
            if (portalData.targetUrl) {
                 if (distanceToPortal < activationDist) {
                     foundNearPortalThisFrame = true; // Flag that we are near *some* portal
                     if (distanceToPortal < nearestExitPortalDist) {
                         nearestExitPortalDist = distanceToPortal;
                         nearestExitPortalId = portalId;
                     }

                     // Check intersection only if collision is required
                     const collisionRequired = interactionConfig.collisionActivation;
                     let intersects = false;
                     if(collisionRequired) {
                        // Recompute player box each frame if needed for accuracy, or use simpler check
                         const playerBox = new THREE.Box3().setFromObject(player);
                         intersects = playerBox.intersectsBox(portalBox);
                     }

                     const shouldActivate = !collisionRequired || intersects;

                     if (shouldActivate) {
                         console.log(`[Main] Activating exit portal (${portalData.label?.text || portalId}). Intersects: ${intersects}, Dist: ${distanceToPortal.toFixed(2)}`);
                         redirectToNextPage(portalData); // Redirect immediately
                         return; // Stop checking other portals once one is activated
                     }
                 }
            }
            // --- Entry Portal Logic (matches entryPortalId, has refUrl) ---
            else if (portalData.refUrl && portalId === currentEntryPortalId) {
                if (distanceToPortal < activationDist) {
                    foundNearPortalThisFrame = true; // Flag that we are near *some* portal
                    if (entryPortalActivationTimer === null) {
                        console.log(`[Main] Near designated entry portal (${portalData.label?.text || portalId}), starting activation timer (${interactionConfig.entryActivationDelay}ms)...`);
                        entryPortalActivationTimer = setTimeout(() => {
                            console.log(`[Main] Activating entry portal. Redirecting back to: ${portalData.refUrl}`);
                            let url = portalData.refUrl;
                            // Basic URL formatting
                            if (!url.startsWith('http://') && !url.startsWith('https://')) {
                                url = 'https://' + url;
                            }

                            // Prepare return parameters (remove entryPortalId, add generic 'portal' flag)
                            const returnParams = new URLSearchParams(window.location.search);
                            returnParams.set('portal', 'true'); // Indicate return from a portal journey
                            returnParams.delete('entryPortalId');
                            // Can add other return info here if needed

                            const paramString = returnParams.toString();
                            const separator = url.includes('?') ? '&' : '?';
                            const finalUrl = url + (paramString ? separator + paramString : '');

                            console.log("[Main] Redirecting back to:", finalUrl);
                            clearPreload(); // Clear any potential exit portal preload
                            window.location.href = finalUrl;

                            entryPortalActivationTimer = null; // Reset timer state
                        }, interactionConfig.entryActivationDelay);
                    }
                } else if (entryPortalActivationTimer !== null) {
                    // Moved away from the entry portal before timer fired
                    console.log("[Main] Moved away from entry portal, cancelling timer.");
                    clearTimeout(entryPortalActivationTimer);
                    entryPortalActivationTimer = null;
                }
            }
        }); // End loop through portals

        // --- Handle Preloading for Nearest Exit Portal ---
        if (nearestExitPortalId !== null && nearestExitPortalId !== isNearPortalId) {
            // Near a new exit portal or first time near one
            clearPreload(); // Clear previous preload if any
            isNearPortalId = nearestExitPortalId;
            const nearestPortalInfo = allPortals.get(nearestExitPortalId);
            if (nearestPortalInfo) {
                 console.log(`[Main] Near exit portal (${nearestPortalInfo.data.label?.text || nearestExitPortalId}), preloading...`);
                 preloadNextPage(nearestPortalInfo.data);
            }
        } else if (nearestExitPortalId === null && isNearPortalId !== null) {
             // No longer near any exit portal
             console.log("[Main] Moved away from all exit portals.");
             clearPreload();
             isNearPortalId = null;
        }

        // --- Fallback clear timer if not near entry portal ---
        // Find if we are near the specific entry portal this frame
        let isNearCurrentEntry = false;
        if(currentEntryPortalId) {
            const entryPortalInfo = allPortals.get(currentEntryPortalId);
            if(entryPortalInfo) {
                 const interactionConfig = { ...defaultPortalInteraction, ...(entryPortalInfo.data.interaction ?? {}) };
                 if(playerCenter.distanceTo(entryPortalInfo.group.position) < interactionConfig.activationDistance) {
                     isNearCurrentEntry = true;
                 }
            }
        }
        // If timer is running but we are no longer near the entry portal, cancel it
        if (!isNearCurrentEntry && entryPortalActivationTimer !== null) {
            console.log("[Main] No longer near designated entry portal, cancelling timer.");
            clearTimeout(entryPortalActivationTimer);
            entryPortalActivationTimer = null;
        }


    } // End player exists check

    // --- Render Scene ---
    renderer.render(scene, camera);
}

function buildNextPageUrl(targetPortalData) {
    const baseUrl = targetPortalData.targetUrl;
    if (!baseUrl) return null;

    let url = baseUrl;
    // Basic URL formatting
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
        url = 'https://' + url;
    }
     if (url.endsWith('/')) {
        url = url.slice(0, -1); // Avoid double slash if base ends with /
    }


    const currentParams = new URLSearchParams(window.location.search);
    const newParams = new URLSearchParams();

    // --- Core Portal Params ---
    // Target portal ID becomes the entryPortalId for the next page
    newParams.set('entryPortalId', targetPortalData.id);
    // Pass player info
    const selfUsername = currentParams.get('username') || 'Pilot'; // Get username or use default
    const playerColor = player.material.color.getHexString(); // Get current player color
    newParams.set('username', selfUsername);
    newParams.set('color', `#${playerColor}`); // Use hex format with #

    // --- Interaction Config Params ---
    const interactionConfig = {
        ...defaultPortalInteraction,
        ...(targetPortalData.interaction ?? {})
    };

    // Forward specified params
    for (const key of interactionConfig.queryParamsToForward) {
        if (currentParams.has(key) && !newParams.has(key)) { // Avoid duplicates
            newParams.set(key, currentParams.get(key)); // Use set to avoid multiple values unless intended
        }
    }

    // Forward other params if configured
    if (interactionConfig.forwardAllOtherParams) {
        for (const [key, value] of currentParams) {
            // Avoid forwarding params already handled or specific to this page
            if (!newParams.has(key) && key !== 'entryPortalId') {
                newParams.set(key, value);
            }
        }
    }

    // Combine URL and params
    const paramString = newParams.toString();
    const separator = url.includes('?') ? '&' : '?'; // Check if base URL already has params
    const finalUrl = url + (paramString ? separator + paramString : '');

    console.log(`[Main] Built next page URL: ${finalUrl}`);
    return finalUrl;
}

function preloadNextPage(targetPortalData) {
    const nextPageUrl = buildNextPageUrl(targetPortalData);
    if (!nextPageUrl) {
        console.warn("[Main] Cannot preload, target URL is missing or invalid for portal:", targetPortalData.id);
        return;
    }

    // Check if preload frame already exists or is currently loading the *same* URL
     if (preloadFrame && preloadFrame.src === nextPageUrl) {
        console.log("[Main] Preload frame already exists for this URL:", nextPageUrl);
        return; // Don't create another one
    }
    // If a frame exists but for a different URL, remove the old one first
     clearPreload();


    console.log("[Main] Preloading next page:", nextPageUrl);

    try {
        const iframe = document.createElement('iframe');
        iframe.id = 'preloadFrame';
        // Styling to hide the iframe effectively
        iframe.style.position = 'absolute';
        iframe.style.width = '1px';
        iframe.style.height = '1px';
        iframe.style.opacity = '0.01'; // Nearly invisible
        iframe.style.pointerEvents = 'none'; // Not interactable
        iframe.style.left = '-10px'; // Position off-screen
        iframe.style.top = '-10px';
        iframe.setAttribute('aria-hidden', 'true'); // Accessibility hint
        iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin'); // Security, adjust if needed

        iframe.src = nextPageUrl; // Set the source URL

        iframe.onerror = () => {
            console.error("[Main] Failed to preload URL (iframe error):", nextPageUrl);
            clearPreload(); // Remove the failed frame
        };
        iframe.onload = () => {
            console.log("[Main] Preload iframe finished loading for:", nextPageUrl);
            // Keep the frame alive until navigation or clearing
        };

        document.body.appendChild(iframe);
        preloadFrame = iframe; // Store reference
    } catch (error) {
        console.error("[Main] Error creating preload iframe:", error);
        preloadFrame = null; // Ensure reference is cleared on error
    }
}

function clearPreload() {
    if (preloadFrame) {
        console.log("[Main] Removing preload iframe.");
        preloadFrame.remove(); // Remove from DOM
        preloadFrame = null; // Clear reference
    }
     isNearPortalId = null; // Also reset the near portal tracking when clearing preload
}

function redirectToNextPage(targetPortalData) {
    const nextPageUrl = buildNextPageUrl(targetPortalData);
    if (!nextPageUrl) {
        console.error("[Main] Cannot redirect, target URL is missing or invalid for portal:", targetPortalData.id);
        return;
    }
    console.log("[Main] Redirecting to:", nextPageUrl);

    // --- Cleanup before redirect ---
    if (entryPortalActivationTimer !== null) {
        console.log("[Main] Cancelling entry portal timer due to exit activation.");
        clearTimeout(entryPortalActivationTimer);
        entryPortalActivationTimer = null;
    }
    // Don't necessarily clear the preload frame immediately, browser might use cache
    // clearPreload(); // Optional: clear frame explicitly if needed

    const interactionConfig = {
        ...defaultPortalInteraction,
        ...(targetPortalData.interaction ?? {})
    };
    const delay = interactionConfig.redirectionDelay;

    // --- Perform Redirect ---
    if (delay > 0) {
        console.log(`[Main] Redirecting in ${delay}ms...`);
        setTimeout(() => {
            window.location.href = nextPageUrl;
        }, delay);
    } else {
        // Small timeout allows console logs to flush before navigation
        setTimeout(() => {
             window.location.href = nextPageUrl;
        }, 10);
    }
}

function onWindowResize() {
    if (camera && renderer) {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
         console.log("[Main] Window resized.");
    }
}

// --- Start Initialization ---
init().catch(error => {
    console.error("[Main] Initialization failed:", error);
    // Optionally display an error message to the user on the page
    const errorDiv = document.createElement('div');
    errorDiv.style.position = 'absolute';
    errorDiv.style.top = '10px';
    errorDiv.style.left = '10px';
    errorDiv.style.padding = '10px';
    errorDiv.style.backgroundColor = 'rgba(255, 0, 0, 0.7)';
    errorDiv.style.color = 'white';
    errorDiv.style.fontFamily = 'sans-serif';
    errorDiv.innerText = 'Error during initialization. Check console for details.';
    document.body.appendChild(errorDiv);
});
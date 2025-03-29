import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { initPlayer } from './player-controls.js';
import {
    startPortalConfig, exitPortalConfig, playerConfig,
    SPAWN_POINT_X, SPAWN_POINT_Y, SPAWN_POINT_Z, SPAWN_OFFSET_Z,
    sceneBackgroundColor, fogColor, fogDensity,
    ambientLightColor, ambientLightIntensity,
    directionalLightColor, directionalLightIntensity, directionalLightPosition,
    groundColor, groundSize,
    cameraVerticalOffset, cameraDistanceOffset, cameraFov, cameraNear, cameraFar,
    controlsDampingFactor, cameraFollowLerpFactor
} from './config.js';
import { 
    createExitPortalRecord,
    createPortalMesh,
    animatePortalParticles,
    buildNextPageUrl,
    preloadNextPage,
    redirectToNextPage,
    subscribeToPortals,
    clearPreloadFrame
} from './portal-utils.js';

// --- Global Variables ---
let scene, camera, renderer, player, clock, controls, ground;
let updatePlayerMovement; // Function from player-controls
let startPortalGroup = null; // Only one start portal (optional)
let startPortalActivationTimer = null; // Timer for start portal delay
const activeExitPortals = new Map(); // Store active THREE.Group exit portals keyed by DB id
let currentNearPortalId = null; // ID of the exit portal the player is near for preloading

// Desired camera offset (relative to player's local space)
const desiredCameraOffset = new THREE.Vector3(0, cameraVerticalOffset, cameraDistanceOffset);
const playerBox = new THREE.Box3(); // Reuse for player collision checks
const portalBox = new THREE.Box3(); // Reuse for portal collision checks

// --- Initialization ---
function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(sceneBackgroundColor);
    const enableFog = true; // Consistent with previous setting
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
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0; // Place ground at Y=0
    scene.add(ground);

    // --- Player Setup ---
    const urlParams = new URLSearchParams(window.location.search);
    const startPortalEnabled = urlParams.has('portal');
    startPortalConfig.enabled = startPortalEnabled; // Update config state (optional, but good practice)
    let initialPlayerPosition;

    const initialPlayerY = Math.max(playerConfig.initialPosition.y, playerConfig.minAltitude); // Ensure player starts above min altitude

    if (startPortalEnabled) {
        console.log("Start portal enabled. Spawning player near portal.");
        // Calculate spawn position relative to start portal config
        const spawnOffset = new THREE.Vector3(0, 0, SPAWN_OFFSET_Z);
        // Apply start portal rotation if needed (assuming only Y rotation for simplicity here)
        // spawnOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), startPortalConfig.rotation.y);
        const spawnPos = startPortalConfig.position.clone().add(spawnOffset);
        initialPlayerPosition = new THREE.Vector3(spawnPos.x, Math.max(startPortalConfig.position.y, playerConfig.minAltitude), spawnPos.z);

        // Create the visual representation of the start portal
        // Note: Using createPortalMesh requires adapting startPortalConfig or the function
        // For simplicity, using a dedicated function or direct creation might be easier
        startPortalGroup = createDedicatedStartPortal(startPortalConfig); // Use a potentially simpler creation function
        const minYStart = (startPortalConfig.torusGeometry.radius + startPortalConfig.torusGeometry.tube) * Math.abs(Math.cos(startPortalConfig.rotation.x));
        startPortalGroup.position.y = Math.max(startPortalConfig.position.y, minYStart);
        scene.add(startPortalGroup);
        console.log("Start Portal created visually at:", startPortalGroup.position);

    } else {
        console.log("Start portal disabled. Player at default start.");
        initialPlayerPosition = new THREE.Vector3(playerConfig.initialPosition.x, initialPlayerY, playerConfig.initialPosition.z);
    }

    const playerControlData = initPlayer(scene, playerConfig, initialPlayerPosition);
    player = playerControlData.player;
    updatePlayerMovement = playerControlData.updatePlayerMovement;


    // --- Exit Portal Setup (via Database) ---
    subscribeToPortals(scene,
        (portalMesh) => { // On Add
            console.log(`Portal mesh ${portalMesh.userData.portalId} added to scene.`);
            activeExitPortals.set(portalMesh.userData.portalId, portalMesh);
        },
        (removedMesh) => { // On Remove
             console.log(`Portal mesh ${removedMesh.userData.portalId} removed from scene.`);
             if (currentNearPortalId === removedMesh.userData.portalId) {
                currentNearPortalId = null;
                clearPreloadFrame(); // Clear preload if the nearby portal was removed
             }
             activeExitPortals.delete(removedMesh.userData.portalId);
        }
    );

    // --- Camera and Controls ---
    const rotatedOffset = desiredCameraOffset.clone().applyQuaternion(player.quaternion);
    const initialCameraPosition = player.position.clone().add(rotatedOffset);
    camera.position.copy(initialCameraPosition);
    camera.lookAt(player.position);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(player.position);
    controls.enablePan = false; // Disable panning
    controls.enableDamping = true;
    controls.dampingFactor = controlsDampingFactor;
    controls.autoRotate = false;
    controls.update(); // Initial update

    // --- Event Listeners ---
    window.addEventListener('resize', onWindowResize, false);

    // --- Start Animation Loop ---
    animate();
}

// Simplified/Dedicated function to create the visual Start Portal
// Avoids mixing DB data structures with initial setup if simpler
function createDedicatedStartPortal(config) {
     const portalGroup = new THREE.Group();
    portalGroup.position.copy(config.position);
    portalGroup.rotation.copy(config.rotation);

    const portalGeometry = new THREE.TorusGeometry(
        config.torusGeometry.radius, config.torusGeometry.tube,
        config.torusGeometry.radialSegments, config.torusGeometry.tubularSegments
    );
    const portalMaterial = new THREE.MeshPhongMaterial(config.torusMaterial);
    const portal = new THREE.Mesh(portalGeometry, portalMaterial);
    portalGroup.add(portal);

    const portalInnerGeometry = new THREE.CircleGeometry(
        config.innerGeometry.radius, config.innerGeometry.segments
    );
    const portalInnerMaterial = new THREE.MeshBasicMaterial(config.innerMaterial);
    const portalInner = new THREE.Mesh(portalInnerGeometry, portalInnerMaterial);
    portalInner.name = "portalInner";
    portalGroup.add(portalInner);

    const particleCount = config.particleCount;
    const particles = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const baseColor = config.particleColor instanceof THREE.Color ? config.particleColor : new THREE.Color(config.particleColor);
    const radius = config.torusGeometry.radius;
    const tube = config.torusGeometry.tube;
    const tubeSpread = tube * config.particleTubeSpreadFactor;
    const radiusSpread = tube * config.particleRadiusSpreadFactor;

    for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        const angle = Math.random() * Math.PI * 2;
        const particleRadiusOffset = (Math.random() - 0.5) * radiusSpread;
        const particleRadius = radius + particleRadiusOffset;

        const tubeAngle = Math.random() * Math.PI * 2;
        const zOffset = Math.cos(tubeAngle) * tube * 0.5 * tubeSpread;
        const radialOffset = Math.sin(tubeAngle) * tube * 0.5 * tubeSpread;

        const mainRingX = Math.cos(angle) * particleRadius;
        const mainRingY = Math.sin(angle) * particleRadius;

        positions[i3] = mainRingX - Math.sin(angle) * radialOffset;
        positions[i3 + 1] = mainRingY + Math.cos(angle) * radialOffset;
        positions[i3 + 2] = zOffset;

        const minColorFactor = 1.0 - config.particleColorVariation;
        const colorFactor = minColorFactor + Math.random() * config.particleColorVariation;
        colors[i3] = baseColor.r * colorFactor;
        colors[i3 + 1] = baseColor.g * colorFactor;
        colors[i3 + 2] = baseColor.b * colorFactor;
    }

    particles.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particles.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const particleMaterial = new THREE.PointsMaterial(config.particleMaterial);
    const particleSystem = new THREE.Points(particles, particleMaterial);
    particleSystem.name = "particleSystem";
    portalGroup.add(particleSystem);

    portalGroup.updateMatrixWorld(true);

    return portalGroup;
}


// --- Animation Loop ---
function animate() {
    requestAnimationFrame(animate); // Loop
    const delta = clock.getDelta();
    const elapsedTime = clock.getElapsedTime();

    // Update Player
    if (updatePlayerMovement && player) {
        updatePlayerMovement(delta, elapsedTime, camera); // Pass camera if needed by controls
    }

    // Update Ground Position (to follow player horizontally)
    if (player && ground) {
        ground.position.x = player.position.x;
        ground.position.z = player.position.z;
        // Keep ground slightly below y=0 to avoid z-fighting if player can go to y=0
        ground.position.y = -0.01;
    }

    // Update Camera and Controls
    if (controls && player) {
        // Calculate desired camera position in world space
        const rotatedOffset = desiredCameraOffset.clone().applyQuaternion(player.quaternion);
        const targetPosition = player.position.clone().add(rotatedOffset);

        // Smoothly interpolate camera position
        camera.position.lerp(targetPosition, cameraFollowLerpFactor);

        // Smoothly interpolate controls target (lookAt point)
        controls.target.lerp(player.position, cameraFollowLerpFactor);

        controls.update(); // Apply damping and update controls state
    }

    // Animate Portals
    if (startPortalGroup && startPortalConfig.enabled) {
        const particles = startPortalGroup.getObjectByName('particleSystem');
        animatePortalParticles(particles, elapsedTime, startPortalConfig, delta);
    }
    activeExitPortals.forEach(portalMesh => {
         const particles = portalMesh.getObjectByName('particleSystem');
         // Pass the specific config stored in userData for this portal
         animatePortalParticles(particles, elapsedTime, portalMesh.userData.config, delta);
    });


    // --- Portal Interactions ---
    if (player) {
        player.updateMatrixWorld(); // Ensure player matrix is up-to-date
        playerBox.setFromObject(player); // Update player bounding box
        const playerCenter = player.position; // Use position directly

        let nearestPortalDistance = Infinity;
        let nearestPortalInfo = null;

        // Check interaction with the Start Portal (if enabled)
        if (startPortalGroup && startPortalConfig.enabled) {
            startPortalGroup.updateMatrixWorld(true); // Ensure portal matrix is up-to-date
            const startPortalCenter = startPortalGroup.position;
            const distanceToStart = playerCenter.distanceTo(startPortalCenter);

            if (distanceToStart < startPortalConfig.activationDistance) {
                if (startPortalActivationTimer === null) {
                    console.log("Near start portal, starting activation timer...");
                    startPortalActivationTimer = setTimeout(() => {
                        const urlParams = new URLSearchParams(window.location.search);
                        const refUrl = urlParams.get('ref');
                        if (refUrl) {
                            console.log(`Activating start portal. Ref URL found: ${refUrl}`);
                            // Build the redirect URL - reuse buildNextPageUrl? No, start portal is simpler.
                            let url = refUrl;
                            if (!url.startsWith('http://') && !url.startsWith('https://')) {
                                url = 'https://' + url;
                            }
                            // Forward necessary params, maybe just 'portal'?
                            const newParams = new URLSearchParams();
                            // Don't add portal=true when going *back* through start portal? Or maybe? Depends on desired flow.
                            // Let's assume for now we just go to the raw ref URL without extra params.
                            // If params are needed:
                            // for (const [key, value] of urlParams) {
                            //     if (key !== 'ref') { newParams.append(key, value); }
                            // }
                            // const paramString = newParams.toString();
                            // const separator = url.includes('?') ? '&' : '?';
                            // const finalUrl = url + (paramString ? separator + paramString : '');
                            const finalUrl = url; // Simple redirection for now

                            console.log("Redirecting to:", finalUrl);
                             clearPreloadFrame(); // Clear any exit portal preloads
                            window.location.href = finalUrl;

                        } else {
                            console.warn("Near start portal, timer expired, but no 'ref' URL parameter found. Cannot redirect.");
                        }
                        startPortalActivationTimer = null; // Reset timer
                    }, startPortalConfig.activationDelay);
                }
            } else if (startPortalActivationTimer !== null) {
                // Moved away from start portal before timer expired
                console.log("Moved away from start portal, cancelling timer.");
                clearTimeout(startPortalActivationTimer);
                startPortalActivationTimer = null;
            }
        } // End Start Portal Check

        // Check interaction with active Exit Portals
        activeExitPortals.forEach((portalMesh, portalId) => {
            portalMesh.updateMatrixWorld(true); // Update matrix
            const portalCenter = portalMesh.position;
            const distanceToExit = playerCenter.distanceTo(portalCenter);
            const portalConfig = portalMesh.userData.config; // Get config for this portal

            if (distanceToExit < portalConfig.activationDistance) {
                // Track the closest portal within activation range
                if (distanceToExit < nearestPortalDistance) {
                    nearestPortalDistance = distanceToExit;
                    nearestPortalInfo = { id: portalId, mesh: portalMesh, config: portalConfig, distance: distanceToExit };
                }
            }
        }); // End Exit Portal Iteration

        // Handle nearest active portal
        if (nearestPortalInfo) {
            // Player is near at least one exit portal
             const portalId = nearestPortalInfo.id;
             const portalMesh = nearestPortalInfo.mesh;
             const portalConfig = nearestPortalInfo.config;

             // Preload if this is the first time near *this specific* portal
             if (currentNearPortalId !== portalId) {
                 clearPreloadFrame(); // Clear any previous preload
                 console.log(`Near exit portal ${portalId}, preloading: ${portalMesh.userData.targetUrlBase}`);
                 preloadNextPage(portalMesh.userData.targetUrlBase, portalConfig);
                 currentNearPortalId = portalId;
             }

            // Check for activation (collision or just distance)
            let shouldActivate = false;
            if (portalConfig.collisionActivation) {
                portalBox.setFromObject(portalMesh); // Update this portal's bounding box
                shouldActivate = playerBox.intersectsBox(portalBox);
            } else {
                shouldActivate = true; // Distance check was already met
            }

            if (shouldActivate) {
                console.log(`Activating exit portal ${portalId}: ${portalMesh.userData.targetUrlBase}`);
                if (startPortalActivationTimer !== null) { // Cancel start timer if activating exit
                    clearTimeout(startPortalActivationTimer);
                    startPortalActivationTimer = null;
                }
                redirectToNextPage(portalMesh.userData.targetUrlBase, portalConfig);
                // No need for further checks in this frame after redirection starts
                return;
            }

        } else {
             // Player is not near any exit portal
             if (currentNearPortalId !== null) {
                 console.log("Moved away from all exit portals.");
                 clearPreloadFrame();
                 currentNearPortalId = null;
             }
        }

    } // End Player Checks

    // --- Render Scene ---
    renderer.render(scene, camera);
}

// --- Event Handlers ---
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// --- Start Application ---
init();
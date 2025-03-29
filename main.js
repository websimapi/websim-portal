import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
    startPortalConfig,
    exitPortalConfig,
    playerConfig,
    SPAWN_POINT_X, SPAWN_POINT_Y, SPAWN_POINT_Z, SPAWN_OFFSET_Z,
    sceneBackgroundColor, ambientLightColor, ambientLightIntensity,
    directionalLightColor, directionalLightIntensity, directionalLightPosition,
    groundColor, groundSize,
    cameraVerticalOffset, cameraDistanceOffset, cameraFov, cameraNear, cameraFar
} from './config.js';

let scene, camera, renderer, player, clock, controls;
let startPortalGroup, startPortalBox, startPortalParticles;
let exitPortalGroup, exitPortalBox, exitPortalParticles;
let startPortalActivationTimer = null;
let preloadFrame = null;
let isNearExitPortal = false; // Track proximity state for preloading

function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(sceneBackgroundColor);

    camera = new THREE.PerspectiveCamera(cameraFov, window.innerWidth / window.innerHeight, cameraNear, cameraFar);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(renderer.domElement);

    clock = new THREE.Clock();

    const ambientLight = new THREE.AmbientLight(ambientLightColor, ambientLightIntensity);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(directionalLightColor, directionalLightIntensity);
    directionalLight.position.copy(directionalLightPosition);
    scene.add(directionalLight);

    const groundGeometry = new THREE.PlaneGeometry(groundSize, groundSize);
    const groundMaterial = new THREE.MeshStandardMaterial({ color: groundColor, side: THREE.DoubleSide });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    scene.add(ground);

    const playerGeometry = new THREE.BoxGeometry(playerConfig.size.width, playerConfig.size.height, playerConfig.size.depth);
    const playerMaterial = new THREE.MeshPhongMaterial({ color: playerConfig.color });
    player = new THREE.Mesh(playerGeometry, playerMaterial);
    player.position.copy(playerConfig.initialPosition);
    player.position.y = playerConfig.size.height / 2;
    scene.add(player);

    const urlParams = new URLSearchParams(window.location.search);
    startPortalConfig.enabled = urlParams.has('portal');

    if (startPortalConfig.enabled) {
        console.log("Start portal enabled. Spawning player near portal.");
        // Calculate spawn position slightly in front of the portal
        const spawnOffset = new THREE.Vector3(0, 0, SPAWN_OFFSET_Z); // Offset along local Z
        spawnOffset.applyEuler(startPortalConfig.rotation); // Rotate offset to match portal rotation
        const spawnPos = startPortalConfig.position.clone().add(spawnOffset);
        player.position.set(spawnPos.x, playerConfig.size.height / 2, spawnPos.z);

        // Create start portal
        startPortalGroup = createPortal(startPortalConfig);
        // Ensure portal is above ground level
        const minYStart = startPortalConfig.torusGeometry.radius + startPortalConfig.torusGeometry.tube;
        startPortalGroup.position.y = Math.max(startPortalConfig.position.y, minYStart);
        scene.add(startPortalGroup);
        startPortalParticles = startPortalGroup.getObjectByName('particleSystem');
        console.log("Start Portal created at:", startPortalGroup.position);
         // Initialize Box3 for start portal (will be updated in animate)
        startPortalBox = new THREE.Box3();

    } else {
        console.log("Start portal disabled (no 'portal' URL parameter). Player at default start.");
        player.position.copy(playerConfig.initialPosition);
        player.position.y = playerConfig.size.height / 2;
    }

    // Set initial camera position and controls target based on final player position
    camera.position.set(player.position.x, player.position.y + cameraVerticalOffset, player.position.z + cameraDistanceOffset);
    camera.lookAt(player.position);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(player.position);
    controls.update();


    // Create exit portal regardless of start portal status
    exitPortalGroup = createPortal(exitPortalConfig);
    const minYExit = exitPortalConfig.torusGeometry.radius + exitPortalConfig.torusGeometry.tube;
    exitPortalGroup.position.y = Math.max(exitPortalConfig.position.y, minYExit);
    const label = createPortalLabel(exitPortalConfig.label);
    label.position.y = exitPortalConfig.label.yOffset; // Relative to portal group center
    exitPortalGroup.add(label);
    scene.add(exitPortalGroup);
    exitPortalParticles = exitPortalGroup.getObjectByName('particleSystem');
    console.log("Exit Portal created at:", exitPortalGroup.position);
    // Initialize Box3 for exit portal (will be updated in animate)
    exitPortalBox = new THREE.Box3();


    window.addEventListener('resize', onWindowResize, false);

    animate();
}

function createPortal(config) {
    const portalGroup = new THREE.Group();
    portalGroup.position.copy(config.position);
    portalGroup.rotation.copy(config.rotation);

    // Portal Ring
    const portalGeometry = new THREE.TorusGeometry(
        config.torusGeometry.radius, config.torusGeometry.tube,
        config.torusGeometry.radialSegments, config.torusGeometry.tubularSegments
    );
    const portalMaterial = new THREE.MeshPhongMaterial(config.torusMaterial);
    const portal = new THREE.Mesh(portalGeometry, portalMaterial);
    portalGroup.add(portal);

    // Inner Surface
    const portalInnerGeometry = new THREE.CircleGeometry(
        config.innerGeometry.radius, config.innerGeometry.segments
    );
    const portalInnerMaterial = new THREE.MeshBasicMaterial(config.innerMaterial);
    const portalInner = new THREE.Mesh(portalInnerGeometry, portalInnerMaterial);
    portalInner.name = "portalInner"; // Might be useful later
    portalGroup.add(portalInner);

    // Particle System
    const particleCount = config.particleCount;
    const particles = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const baseColor = config.particleColor;
    const radius = config.torusGeometry.radius;
    const tube = config.torusGeometry.tube;
    const tubeSpread = tube * config.particleTubeSpreadFactor;
    const radiusSpread = tube * config.particleRadiusSpreadFactor;

    for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        const angle = Math.random() * Math.PI * 2;
        // Spread particles within the torus volume
        const particleRadiusOffset = (Math.random() - 0.5) * radiusSpread;
        const particleRadius = radius + particleRadiusOffset;

        positions[i3] = Math.cos(angle) * particleRadius; // x position on the ring
        positions[i3 + 1] = Math.sin(angle) * particleRadius; // y position on the ring

        // Calculate z offset based on how far from the center radius the particle is,
        // making the distribution more like a torus and less like a flat disc + tube
        const zSpreadScale = Math.sqrt(Math.max(0, 1 - Math.pow(particleRadiusOffset / (radiusSpread * 0.5), 2)));
        positions[i3 + 2] = (Math.random() - 0.5) * tubeSpread * zSpreadScale; // z position within the tube thickness

        // Color variation
        const minColorFactor = 1.0 - config.particleColorVariation; // e.g., 1.0 - 0.2 = 0.8
        const colorFactor = minColorFactor + Math.random() * config.particleColorVariation; // e.g., 0.8 + random * 0.2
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

    // Immediately update the world matrix after creation and adding to scene
    portalGroup.updateMatrixWorld(true);

    return portalGroup;
}

function createPortalLabel(labelConfig) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.width = labelConfig.canvasWidth;
    canvas.height = labelConfig.canvasHeight;

    // Set background to fully transparent for testing anti-aliasing
    context.fillStyle = 'rgba(0,0,0,0)';
    context.fillRect(0, 0, canvas.width, canvas.height);

    // Draw text
    context.fillStyle = labelConfig.fillStyle;
    context.font = labelConfig.font;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(labelConfig.text, canvas.width / 2, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;

    const labelGeometry = new THREE.PlaneGeometry(labelConfig.planeWidth, labelConfig.planeHeight);
    const labelMaterial = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false // Prevents label from occluding portal parts incorrectly
    });
    const labelMesh = new THREE.Mesh(labelGeometry, labelMaterial);
    // Rotation adjustment if needed - often labels look better facing the camera
    // labelMesh.lookAt(camera.position); // Simple lookAt - might need Billboard effect
    // labelMesh.rotation.x = 0; // Example: Keep it upright if lookAt tilts it
    return labelMesh;
}

function animatePortalParticles(particleSystem, elapsedTime, config) {
    if (!particleSystem) return;
    const positions = particleSystem.geometry.attributes.position.array;
    const count = positions.length / 3;

    // Use config values for animation parameters
    const freq = config.particleOscillationFreq;
    const amp = config.particleOscillationAmplitude * config.particleAnimationSpeed; // Scale amplitude by general speed
    const phase = config.particlePhaseMultiplier;
    const swirl = config.particleSwirlSpeed * config.particleAnimationSpeed * 100; // Scale swirl speed


    for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        // Simple oscillation along local Z axis
        // Add a base offset to avoid everything being zero at elapsedTime 0
        const timeOffset = elapsedTime * freq + i * phase;
        positions[i3 + 2] += Math.sin(timeOffset) * amp; // Modifies the Z pos

        // Add more complex movement here if desired (e.g., swirling)
    }
    particleSystem.geometry.attributes.position.needsUpdate = true;

    // Apply swirl rotation
    particleSystem.rotation.z += swirl;
}

function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    const elapsedTime = clock.getElapsedTime();

    if (controls) controls.update(); // Update OrbitControls

    // Animate player bobbing if enabled
    if (playerConfig.enableBobbing) {
        player.position.y = (playerConfig.size.height / 2) + Math.sin(elapsedTime * playerConfig.bobbingSpeed) * playerConfig.bobbingAmplitude;
    } else {
         player.position.y = playerConfig.size.height / 2; // Keep player grounded if bobbing is off
    }


    // Animate portal particles using config
    animatePortalParticles(startPortalParticles, elapsedTime, startPortalConfig);
    animatePortalParticles(exitPortalParticles, elapsedTime, exitPortalConfig);

    if (player) {
        player.updateMatrixWorld(); // Ensure player matrix is up-to-date
        const playerBox = new THREE.Box3().setFromObject(player);
        const playerCenter = playerBox.getCenter(new THREE.Vector3());

        // --- Start Portal Logic ---
        if (startPortalConfig.enabled && startPortalGroup) {
             // Update portal bounding box every frame
            startPortalGroup.updateMatrixWorld(true); // Ensure portal matrix is updated if it moves/rotates
            startPortalBox.setFromObject(startPortalGroup);
            const startPortalCenter = startPortalBox.getCenter(new THREE.Vector3());
            const distanceToStart = playerCenter.distanceTo(startPortalCenter);

            if (distanceToStart < startPortalConfig.activationDistance) {
                if (startPortalActivationTimer === null) {
                    console.log("Near start portal, starting activation timer...");
                    startPortalActivationTimer = setTimeout(() => {
                        const urlParams = new URLSearchParams(window.location.search);
                        const refUrl = urlParams.get('ref');
                        if (refUrl) {
                            console.log(`Activating start portal. Ref URL found: ${refUrl}`);
                            let url = refUrl;
                            // Basic URL validation/prefixing
                            if (!url.startsWith('http://') && !url.startsWith('https://')) {
                                url = 'https://' + url;
                            }

                            const newParams = new URLSearchParams();
                            newParams.append('portal', 'true'); // Mark arrival

                            // Forward existing params (excluding 'ref')
                            for (const [key, value] of urlParams) {
                                if (key !== 'ref') {
                                    newParams.append(key, value);
                                }
                            }

                            // Build final URL
                            const paramString = newParams.toString();
                            // Check if base URL already has query params
                            const separator = url.includes('?') ? '&' : '?';
                            const finalUrl = url + (paramString ? separator + paramString : '');

                            console.log("Redirecting to:", finalUrl);
                            window.location.href = finalUrl;

                        } else {
                            console.warn("Near start portal, timer expired, but no 'ref' URL parameter found. Cannot redirect.");
                        }
                        startPortalActivationTimer = null; // Reset timer state
                    }, startPortalConfig.activationDelay);
                }
            } else if (startPortalActivationTimer !== null) {
                // Player moved away before timer expired
                console.log("Moved away from start portal, cancelling timer.");
                clearTimeout(startPortalActivationTimer);
                startPortalActivationTimer = null;
            }
        }

        // --- Exit Portal Logic ---
        if (exitPortalGroup) {
            // Update portal bounding box every frame
            exitPortalGroup.updateMatrixWorld(true);
            exitPortalBox.setFromObject(exitPortalGroup);
            const exitPortalCenter = exitPortalBox.getCenter(new THREE.Vector3());
            const distanceToExit = playerCenter.distanceTo(exitPortalCenter);

            if (distanceToExit < exitPortalConfig.activationDistance) {
                // Player is near the exit portal
                if (!isNearExitPortal) {
                    isNearExitPortal = true;
                    console.log("Near exit portal, preloading next page...");
                    preloadNextPage(exitPortalConfig.targetUrlBase);
                }

                // Check for activation (collision or just proximity)
                const shouldActivate = !exitPortalConfig.collisionActivation || playerBox.intersectsBox(exitPortalBox);

                if (shouldActivate) {
                    console.log("Activating exit portal.");
                    redirectToNextPage(exitPortalConfig.targetUrlBase);
                    // Note: Redirection will stop further execution in this frame/page
                }
            } else {
                // Player is not near the exit portal
                if (isNearExitPortal) {
                    console.log("Moved away from exit portal.");
                    isNearExitPortal = false;
                    // Optionally cancel preloading if needed, though letting it finish is usually fine.
                     if (preloadFrame) {
                         console.log("Removing preload iframe.");
                         preloadFrame.remove();
                         preloadFrame = null;
                     }
                }
            }
        }
    }

    renderer.render(scene, camera);
}

function buildNextPageUrl(baseUrl) {
    const currentParams = new URLSearchParams(window.location.search);
    const newParams = new URLSearchParams();

    // Mark arrival via portal
    newParams.append('portal', 'true');

    // Add player info (using config and potentially URL params as fallback/override)
    const selfUsername = currentParams.get('username') || 'Guest';
    const playerColorString = '#' + playerConfig.color.toString(16).padStart(6, '0');
    const playerColor = currentParams.get('color') || playerColorString;
    const currentSpeed = playerConfig.speed; // Get speed from config

    newParams.append('username', selfUsername);
    newParams.append('color', playerColor);
    newParams.append('speed', currentSpeed.toString());

    // Forward specific parameters if they exist
    for (const key of exitPortalConfig.queryParamsToForward) {
        if (currentParams.has(key) && !newParams.has(key)) { // Avoid duplicates
            newParams.append(key, currentParams.get(key));
        }
    }

    // Forward all other parameters if configured
    if (exitPortalConfig.forwardAllOtherParams) {
        for (const [key, value] of currentParams) {
            // Avoid adding params already handled or special params like 'portal' itself if coming from URL
            if (!newParams.has(key) && key !== 'portal') {
                newParams.append(key, value);
            }
        }
    }

    // Append params to base URL
    const paramString = newParams.toString();
    // Check if base URL already has query params
    const separator = baseUrl.includes('?') ? '&' : '?';
    return baseUrl + (paramString ? separator + paramString : '');
}


function preloadNextPage(baseUrl) {
    if (!preloadFrame && !document.getElementById('preloadFrame')) { // Check if already preloading
        const nextPageUrl = buildNextPageUrl(baseUrl);
        console.log("Preloading next page:", nextPageUrl);

        const iframe = document.createElement('iframe');
        iframe.id = 'preloadFrame';
        iframe.style.position = 'absolute'; // Keep it out of layout flow
        iframe.style.width = '1px';
        iframe.style.height = '1px';
        iframe.style.opacity = '0.01'; // Make it tiny and near invisible
        iframe.style.pointerEvents = 'none'; // Prevent interaction
        iframe.style.left = '-10px'; // Position off-screen
        iframe.style.top = '-10px';

        iframe.src = nextPageUrl;
        iframe.onerror = () => {
            console.error("Failed to preload URL:", nextPageUrl);
            preloadFrame = null; // Reset flag on error
            if(iframe.parentNode) {
                 iframe.remove(); // Clean up failed iframe
            }
        };
        document.body.appendChild(iframe);
        preloadFrame = iframe; // Set flag
    }
}

function redirectToNextPage(baseUrl) {
     const nextPageUrl = buildNextPageUrl(baseUrl);
     console.log("Redirecting to:", nextPageUrl);
     if (exitPortalConfig.redirectionDelay > 0) {
         setTimeout(() => {
             window.location.href = nextPageUrl;
         }, exitPortalConfig.redirectionDelay);
     } else {
         window.location.href = nextPageUrl; // Immediate redirection
     }
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

init();
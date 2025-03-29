import * as THREE from 'three';
import { startPortalConfig, exitPortalConfig, playerConfig, SPAWN_POINT_X, SPAWN_POINT_Y, SPAWN_POINT_Z } from './config.js';

let scene, camera, renderer, player, clock;
let startPortalGroup, startPortalBox, startPortalParticles;
let exitPortalGroup, exitPortalBox, exitPortalParticles;
let startPortalActivationTimer = null;

// --- Initialization ---
function init() {
    // Scene setup
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(renderer.domElement);
    clock = new THREE.Clock();

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
    directionalLight.position.set(5, 10, 7.5);
    scene.add(directionalLight);

    // Ground (optional, for context)
    const groundGeometry = new THREE.PlaneGeometry(1000, 1000);
    const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x808080, side: THREE.DoubleSide });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    // Player (simple representation)
    const playerGeometry = new THREE.BoxGeometry(playerConfig.size.width, playerConfig.size.height, playerConfig.size.depth);
    const playerMaterial = new THREE.MeshPhongMaterial({ color: playerConfig.color });
    player = new THREE.Mesh(playerGeometry, playerMaterial);
    player.position.copy(playerConfig.initialPosition);
    scene.add(player);

    // Camera position
    camera.position.set(0, 70, 100);
    camera.lookAt(scene.position);

    // --- Create Portals ---
    if (startPortalConfig.enabled) {
        startPortalGroup = createPortal(startPortalConfig);
        scene.add(startPortalGroup);
        startPortalBox = new THREE.Box3().setFromObject(startPortalGroup);
        startPortalParticles = startPortalGroup.getObjectByName('particleSystem');
    }

    exitPortalGroup = createPortal(exitPortalConfig);
    // Add label to exit portal
    const label = createPortalLabel(exitPortalConfig.label);
    label.position.y = exitPortalConfig.label.yOffset;
    exitPortalGroup.add(label);

    scene.add(exitPortalGroup);
    exitPortalBox = new THREE.Box3().setFromObject(exitPortalGroup);
    exitPortalParticles = exitPortalGroup.getObjectByName('particleSystem');


    // Handle window resize
    window.addEventListener('resize', onWindowResize, false);

    // Start animation loop
    animate();
}

// --- Portal Creation Function ---
function createPortal(config) {
    const portalGroup = new THREE.Group();
    portalGroup.position.copy(config.position);
    portalGroup.rotation.copy(config.rotation);

    // Portal Torus
    const portalGeometry = new THREE.TorusGeometry(
        config.torusGeometry.radius, config.torusGeometry.tube,
        config.torusGeometry.radialSegments, config.torusGeometry.tubularSegments
    );
    const portalMaterial = new THREE.MeshPhongMaterial(config.torusMaterial);
    const portal = new THREE.Mesh(portalGeometry, portalMaterial);
    portalGroup.add(portal);

    // Portal Inner Surface
    const portalInnerGeometry = new THREE.CircleGeometry(
        config.innerGeometry.radius, config.innerGeometry.segments
    );
    // Shader material for pulsing/swirling effect (optional enhancement)
    const portalInnerMaterial = new THREE.MeshBasicMaterial(config.innerMaterial);
    // Add simple time uniform for potential shader effects
    // portalInnerMaterial.onBeforeCompile = shader => {
    //     shader.uniforms.time = { value: 0 };
    //     shader.fragmentShader = 'uniform float time;\n' + shader.fragmentShader;
    //     // Example modification: pulse opacity
    //     shader.fragmentShader = shader.fragmentShader.replace(
    //         '#include <color_fragment>',
    //         `#include <color_fragment>
    //          float pulse = (sin(time * 3.0) + 1.0) / 2.0 * 0.3 + 0.7; // Pulse between 0.7 and 1.0
    //          diffuseColor.a *= pulse;
    //         `
    //     );
    //     portalInnerMaterial.userData.shader = shader; // Store shader reference
    // };
    const portalInner = new THREE.Mesh(portalInnerGeometry, portalInnerMaterial);
    portalGroup.add(portalInner);
    portalInner.name = "portalInner"; // Name for potential access

    // Particle System
    const particleCount = config.particleCount;
    const particles = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const baseColor = config.particleColor;

    for (let i = 0; i < particleCount * 3; i += 3) {
        const angle = Math.random() * Math.PI * 2;
        const radius = config.torusGeometry.radius + (Math.random() - 0.5) * config.torusGeometry.tube * 2; // Around the torus
        positions[i] = Math.cos(angle) * radius;
        positions[i + 1] = Math.sin(angle) * radius;
        positions[i + 2] = (Math.random() - 0.5) * config.torusGeometry.tube * 2; // Spread around tube thickness

        // Color variation
        colors[i] = baseColor.r * (0.8 + Math.random() * 0.2);
        colors[i + 1] = baseColor.g * (0.8 + Math.random() * 0.2);
        colors[i + 2] = baseColor.b * (0.8 + Math.random() * 0.2);
    }

    particles.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particles.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const particleMaterial = new THREE.PointsMaterial(config.particleMaterial);
    const particleSystem = new THREE.Points(particles, particleMaterial);
    particleSystem.name = "particleSystem"; // Name for easy access
    portalGroup.add(particleSystem);

    return portalGroup;
}

// --- Portal Label Creation ---
function createPortalLabel(labelConfig) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.width = labelConfig.canvasWidth;
    canvas.height = labelConfig.canvasHeight;
    context.fillStyle = labelConfig.fillStyle;
    context.font = labelConfig.font;
    context.textAlign = 'center';
    context.textBaseline = 'middle'; // Center text vertically
    context.fillText(labelConfig.text, canvas.width / 2, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);
    const labelGeometry = new THREE.PlaneGeometry(labelConfig.planeWidth, labelConfig.planeHeight);
    const labelMaterial = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false // Prevent label from obscuring portal elements behind it
    });
    const labelMesh = new THREE.Mesh(labelGeometry, labelMaterial);
    return labelMesh;
}


// --- Animation & Interaction ---
function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta(); // Get time delta for smoother animations
    const elapsedTime = clock.getElapsedTime();

    // Animate Portals
    if (startPortalGroup && startPortalParticles) {
        animatePortalParticles(startPortalParticles, elapsedTime, startPortalConfig.particleAnimationSpeed);
        // Animate inner surface shader time if applicable
        // const innerMat = startPortalGroup.getObjectByName('portalInner')?.material;
        // if (innerMat?.userData?.shader) {
        //     innerMat.userData.shader.uniforms.time.value = elapsedTime;
        // }
    }
    if (exitPortalGroup && exitPortalParticles) {
        animatePortalParticles(exitPortalParticles, elapsedTime, exitPortalConfig.particleAnimationSpeed);
        // Animate inner surface shader time if applicable
        // const innerMat = exitPortalGroup.getObjectByName('portalInner')?.material;
        // if (innerMat?.userData?.shader) {
        //     innerMat.userData.shader.uniforms.time.value = elapsedTime;
        // }
    }

    // Simple Player Movement Example (Replace with your actual player controls)
    // player.position.x += Math.sin(elapsedTime) * 0.1;
    // player.position.z += Math.cos(elapsedTime * 0.5) * 0.1;
    player.position.needsUpdate = true; // Important if player position is updated elsewhere


    // --- Portal Interaction Logic ---
    if (player) {
        const playerBox = new THREE.Box3().setFromObject(player);
        const playerCenter = playerBox.getCenter(new THREE.Vector3());

        // Start Portal Check
        if (startPortalConfig.enabled && startPortalGroup && startPortalBox) {
            const startPortalCenter = startPortalBox.getCenter(new THREE.Vector3());
            const distanceToStart = playerCenter.distanceTo(startPortalCenter);

            if (distanceToStart < startPortalConfig.activationDistance) {
                if (startPortalActivationTimer === null) { // Start timer only once
                    console.log("Near start portal, starting timer...");
                     startPortalActivationTimer = setTimeout(() => {
                        const refUrl = new URLSearchParams(window.location.search).get('ref');
                        if (refUrl) {
                            console.log("Activating start portal, redirecting to:", refUrl);
                            // Add https if not present and forward *relevant* query params
                            let url = refUrl;
                            if (!url.startsWith('http://') && !url.startsWith('https://')) {
                                url = 'https://' + url;
                            }

                            const currentParams = new URLSearchParams(window.location.search);
                            const newParams = new URLSearchParams();
                            // Forward specific params (adjust as needed)
                            for (const key of exitPortalConfig.queryParamsToForward) {
                                if (currentParams.has(key)) {
                                    newParams.append(key, currentParams.get(key));
                                }
                            }
                             // Add 'portal=true' to indicate arrival via portal
                            newParams.append('portal', 'true');

                            const paramString = newParams.toString();
                            window.location.href = url + (paramString ? '?' + paramString : '');
                        } else {
                            console.warn("Near start portal, but no 'ref' URL parameter found.");
                        }
                        startPortalActivationTimer = null; // Reset timer after execution
                    }, startPortalConfig.activationDelay);
                }
            } else if (startPortalActivationTimer !== null) {
                // If player moves away before timer finishes, cancel it
                console.log("Moved away from start portal, cancelling timer.");
                clearTimeout(startPortalActivationTimer);
                startPortalActivationTimer = null;
            }
        }

        // Exit Portal Check
        if (exitPortalGroup && exitPortalBox) {
            const exitPortalCenter = exitPortalBox.getCenter(new THREE.Vector3());
            const distanceToExit = playerCenter.distanceTo(exitPortalCenter);

            if (distanceToExit < exitPortalConfig.activationDistance) {
                // Optional: Preload next page
                 preloadNextPage(exitPortalConfig.targetUrlBase);

                // Check for actual collision if required
                 if (!exitPortalConfig.collisionActivation || playerBox.intersectsBox(exitPortalBox)) {
                     console.log("Activating exit portal, redirecting...");
                     redirectToNextPage(exitPortalConfig.targetUrlBase);
                 }
            }
        }
    }


    renderer.render(scene, camera);
}

// --- Animate Portal Particles ---
function animatePortalParticles(particleSystem, elapsedTime, speed) {
    const positions = particleSystem.geometry.attributes.position.array;
    const count = positions.length / 3;
    for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        // Simple oscillating motion along local Y axis (relative to particle's ring position)
        // Use particle index 'i' to vary the phase, creating a wave-like effect
        positions[i3 + 1] += speed * Math.sin(elapsedTime * 2.0 + i * 0.1); // Adjust frequency and phase multiplier
    }
    particleSystem.geometry.attributes.position.needsUpdate = true;
}


// --- Preloading and Redirection ---
let preloadFrame = null;
function preloadNextPage(baseUrl) {
    if (!preloadFrame && !document.getElementById('preloadFrame')) {
        console.log("Preloading:", baseUrl);
        const nextPage = buildNextPageUrl(baseUrl);

        const iframe = document.createElement('iframe');
        iframe.id = 'preloadFrame';
        iframe.style.display = 'none';
        iframe.src = nextPage;
        document.body.appendChild(iframe);
        preloadFrame = iframe; // Store reference
    }
}

function redirectToNextPage(baseUrl) {
     const nextPage = buildNextPageUrl(baseUrl);
     window.location.href = nextPage;
}

function buildNextPageUrl(baseUrl) {
    const currentParams = new URLSearchParams(window.location.search);
    const newParams = new URLSearchParams();

    // Add standard portal parameters
    newParams.append('portal', 'true');
    // Example: Get player info (replace with actual values)
    const selfUsername = currentParams.get('username') || 'Guest'; // Example default
    const playerColor = currentParams.get('color') || 'blue'; // Example default
    const currentSpeed = playerConfig.speed; // Example getting from config

    newParams.append('username', selfUsername);
    newParams.append('color', playerColor);
    newParams.append('speed', currentSpeed);

    // Forward specified parameters from current URL
    for (const key of exitPortalConfig.queryParamsToForward) {
        if (currentParams.has(key) && !newParams.has(key)) { // Avoid duplicates
            newParams.append(key, currentParams.get(key));
        }
    }

    // Forward *all* other existing params *except* 'ref' (if present)
    for (const [key, value] of currentParams) {
        if (key !== 'ref' && !newParams.has(key)) {
             newParams.append(key, value);
        }
    }


    const paramString = newParams.toString();
    return baseUrl + (paramString ? '?' + paramString : '');
}


// --- Utility Functions ---
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// --- Start ---
init();

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'; // Example controls
import { startPortalConfig, exitPortalConfig, playerConfig, SPAWN_POINT_X, SPAWN_POINT_Y, SPAWN_POINT_Z } from './config.js';

let scene, camera, renderer, player, clock, controls;
let startPortalGroup, startPortalBox, startPortalParticles;
let exitPortalGroup, exitPortalBox, exitPortalParticles;
let startPortalActivationTimer = null;
let preloadFrame = null; // Track the preload iframe

// --- Initialization ---
function init() {
    // Scene setup
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111111); // Dark background

    // Camera setup
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000); // Increased far plane

    // Renderer setup
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(renderer.domElement);

    // Clock
    clock = new THREE.Clock();

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
    directionalLight.position.set(50, 100, 75);
    scene.add(directionalLight);

    // Ground (optional, for context)
    const groundGeometry = new THREE.PlaneGeometry(1000, 1000);
    const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x333333, side: THREE.DoubleSide });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0; // Set ground at y=0
    scene.add(ground);

    // --- Player Setup ---
    const playerGeometry = new THREE.BoxGeometry(playerConfig.size.width, playerConfig.size.height, playerConfig.size.depth);
    const playerMaterial = new THREE.MeshPhongMaterial({ color: playerConfig.color });
    player = new THREE.Mesh(playerGeometry, playerMaterial);
    // Adjust initial Y position to be half the height above the ground
    player.position.copy(playerConfig.initialPosition);
    player.position.y = playerConfig.size.height / 2; // Place bottom on ground
    scene.add(player);

    // Set camera initial position and look at player
    camera.position.set(player.position.x, player.position.y + 30, player.position.z + 50);
    camera.lookAt(player.position);

    // --- Controls (Example: OrbitControls) ---
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(player.position); // Make controls orbit around player start
    controls.update();

    // --- Check URL for 'portal' parameter ---
    const urlParams = new URLSearchParams(window.location.search);
    startPortalConfig.enabled = urlParams.has('portal');

    // --- Create Portals ---
    if (startPortalConfig.enabled) {
        console.log("Start portal enabled.");
        // Adjust player start position if coming through portal
        player.position.set(SPAWN_POINT_X, playerConfig.size.height / 2, SPAWN_POINT_Z);
        // Move camera to new player spawn
        camera.position.set(player.position.x, player.position.y + 30, player.position.z + 50);
        controls.target.copy(player.position);
        controls.update();

        startPortalGroup = createPortal(startPortalConfig);
        // Ensure start portal position Y is adjusted for ground
        startPortalGroup.position.y = Math.max(startPortalConfig.position.y, startPortalConfig.torusGeometry.radius + startPortalConfig.torusGeometry.tube);
        scene.add(startPortalGroup);
        // Wait a frame for matrix updates before creating the box
        setTimeout(() => {
             if (startPortalGroup) startPortalBox = new THREE.Box3().setFromObject(startPortalGroup);
        }, 0);
        startPortalParticles = startPortalGroup.getObjectByName('particleSystem');
    } else {
        console.log("Start portal disabled (no 'portal' URL parameter).");
    }

    // Always create Exit Portal
    exitPortalGroup = createPortal(exitPortalConfig);
    // Ensure exit portal position Y is adjusted for ground
    exitPortalGroup.position.y = Math.max(exitPortalConfig.position.y, exitPortalConfig.torusGeometry.radius + exitPortalConfig.torusGeometry.tube);
    // Add label to exit portal
    const label = createPortalLabel(exitPortalConfig.label);
    label.position.y = exitPortalConfig.label.yOffset;
    exitPortalGroup.add(label);
    scene.add(exitPortalGroup);
    // Wait a frame for matrix updates before creating the box
     setTimeout(() => {
        if (exitPortalGroup) exitPortalBox = new THREE.Box3().setFromObject(exitPortalGroup);
    }, 0);
    exitPortalParticles = exitPortalGroup.getObjectByName('particleSystem');


    // Handle window resize
    window.addEventListener('resize', onWindowResize, false);

    // Start animation loop
    animate();
}

// --- Portal Creation Function ---
function createPortal(config) {
    const portalGroup = new THREE.Group();
    portalGroup.position.copy(config.position);
    portalGroup.rotation.copy(config.rotation);

    // Portal Torus
    const portalGeometry = new THREE.TorusGeometry(
        config.torusGeometry.radius, config.torusGeometry.tube,
        config.torusGeometry.radialSegments, config.torusGeometry.tubularSegments
    );
    const portalMaterial = new THREE.MeshPhongMaterial(config.torusMaterial);
    const portal = new THREE.Mesh(portalGeometry, portalMaterial);
    portalGroup.add(portal);

    // Portal Inner Surface
    const portalInnerGeometry = new THREE.CircleGeometry(
        config.innerGeometry.radius, config.innerGeometry.segments
    );
    const portalInnerMaterial = new THREE.MeshBasicMaterial(config.innerMaterial);
    // Optional: Add shader logic here later if needed
    const portalInner = new THREE.Mesh(portalInnerGeometry, portalInnerMaterial);
    portalInner.name = "portalInner";
    portalGroup.add(portalInner);

    // Particle System
    const particleCount = config.particleCount;
    const particles = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const baseColor = config.particleColor;
    const radius = config.torusGeometry.radius;
    const tube = config.torusGeometry.tube;

    for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        const angle = Math.random() * Math.PI * 2;
        const particleRadius = radius + (Math.random() - 0.5) * tube * 2; // Distribute around the torus center

        positions[i3] = Math.cos(angle) * particleRadius; // x in the plane of the torus
        positions[i3 + 1] = Math.sin(angle) * particleRadius; // y in the plane of the torus
        positions[i3 + 2] = (Math.random() - 0.5) * tube * 1.5; // z perpendicular to the torus plane

        // Color variation
        colors[i3] = baseColor.r * (0.8 + Math.random() * 0.2);
        colors[i3 + 1] = baseColor.g * (0.8 + Math.random() * 0.2);
        colors[i3 + 2] = baseColor.b * (0.8 + Math.random() * 0.2);
    }

    particles.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particles.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const particleMaterial = new THREE.PointsMaterial(config.particleMaterial);
    const particleSystem = new THREE.Points(particles, particleMaterial);
    particleSystem.name = "particleSystem";
    portalGroup.add(particleSystem);

    return portalGroup;
}

// --- Portal Label Creation ---
function createPortalLabel(labelConfig) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.width = labelConfig.canvasWidth;
    canvas.height = labelConfig.canvasHeight;
    context.fillStyle = labelConfig.fillStyle;
    context.font = labelConfig.font;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(labelConfig.text, canvas.width / 2, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true; // Ensure texture updates

    const labelGeometry = new THREE.PlaneGeometry(labelConfig.planeWidth, labelConfig.planeHeight);
    const labelMaterial = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false // Prevent visual issues with transparency
    });
    const labelMesh = new THREE.Mesh(labelGeometry, labelMaterial);
    return labelMesh;
}

// --- Animate Portal Particles ---
function animatePortalParticles(particleSystem, elapsedTime, speedFactor) {
    if (!particleSystem) return;
    const positions = particleSystem.geometry.attributes.position.array;
    const count = positions.length / 3;
    // Animate particles - simple circular motion in their local XY plane + oscillation
    for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        // Add subtle oscillation perpendicular to the portal face (local Z)
        positions[i3 + 2] += speedFactor * Math.sin(elapsedTime * 5.0 + i * 0.5) * 0.1; // Adjust multipliers for effect
    }
    particleSystem.geometry.attributes.position.needsUpdate = true;

     // Rotate particles slowly for a swirling effect
    particleSystem.rotation.z += 0.001;
}


// --- Animation & Interaction Loop ---
function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    const elapsedTime = clock.getElapsedTime();

    // Update controls if using them
    controls.update();

    // --- Simple Player Movement Example (Arrow Keys) ---
    // Replace with your actual player movement logic
    // This is just for demonstration to move the player towards portals
    const moveDistance = 50 * delta; // units per second
    // if (keyboardState['ArrowUp']) player.translateZ(-moveDistance);
    // if (keyboardState['ArrowDown']) player.translateZ(moveDistance);
    // if (keyboardState['ArrowLeft']) player.translateX(-moveDistance);
    // if (keyboardState['ArrowRight']) player.translateX(moveDistance);
    // Make player bob up and down slightly for testing
    player.position.y = (playerConfig.size.height / 2) + Math.sin(elapsedTime * 2) * 1;


    // Animate Portals Particles
    animatePortalParticles(startPortalParticles, elapsedTime, startPortalConfig.particleAnimationSpeed);
    animatePortalParticles(exitPortalParticles, elapsedTime, exitPortalConfig.particleAnimationSpeed);

    // Update Portal Inner Surface Shaders (if implemented)
    // updatePortalShader(startPortalGroup, elapsedTime);
    // updatePortalShader(exitPortalGroup, elapsedTime);


    // --- Portal Interaction Logic ---
    if (player) {
        // Crucially update the player's world matrix BEFORE calculating bounding box
        player.updateMatrixWorld();
        const playerBox = new THREE.Box3().setFromObject(player);
        const playerCenter = playerBox.getCenter(new THREE.Vector3());

        // Start Portal Check
        if (startPortalConfig.enabled && startPortalGroup && startPortalBox) {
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
                            // Ensure URL has http/https prefix
                            if (!url.startsWith('http://') && !url.startsWith('https://')) {
                                url = 'https://' + url;
                            }

                            // Build new query parameters for the target URL
                            const newParams = new URLSearchParams();
                            // Add 'portal=true' to signal arrival method
                            newParams.append('portal', 'true');

                            // Forward *all* current parameters *except* 'ref' itself
                            for (const [key, value] of urlParams) {
                                if (key !== 'ref') {
                                    newParams.append(key, value);
                                }
                            }

                            const paramString = newParams.toString();
                            const finalUrl = url + (paramString ? '?' + paramString : '');
                            console.log("Redirecting to:", finalUrl);
                            window.location.href = finalUrl;

                        } else {
                            console.warn("Near start portal, timer expired, but no 'ref' URL parameter found. Cannot redirect.");
                        }
                        startPortalActivationTimer = null; // Reset timer
                    }, startPortalConfig.activationDelay);
                }
            } else if (startPortalActivationTimer !== null) {
                // Player moved away before timer finished
                console.log("Moved away from start portal, cancelling timer.");
                clearTimeout(startPortalActivationTimer);
                startPortalActivationTimer = null;
            }
        }

        // Exit Portal Check
        if (exitPortalGroup && exitPortalBox) {
            const exitPortalCenter = exitPortalBox.getCenter(new THREE.Vector3());
            const distanceToExit = playerCenter.distanceTo(exitPortalCenter);

            if (distanceToExit < exitPortalConfig.activationDistance) {
                // Player is close enough, start preloading (if not already started)
                 preloadNextPage(exitPortalConfig.targetUrlBase);

                 // Check if player actually intersects the box if required, or just proximity is enough
                 const shouldActivate = !exitPortalConfig.collisionActivation || playerBox.intersectsBox(exitPortalBox);

                 if (shouldActivate) {
                     console.log("Activating exit portal.");
                     redirectToNextPage(exitPortalConfig.targetUrlBase);
                 } else if (exitPortalConfig.collisionActivation) {
                     // console.log("Near exit portal, but collision required and not yet intersecting."); // Optional log
                 }
            }
        }
    }

    renderer.render(scene, camera);
}

// --- Preloading and Redirection ---
function buildNextPageUrl(baseUrl) {
    const currentParams = new URLSearchParams(window.location.search);
    const newParams = new URLSearchParams();

    // 1. Add mandatory 'portal=true' param
    newParams.append('portal', 'true');

    // 2. Add/Update standard player/session params defined in config
    const selfUsername = currentParams.get('username') || 'Guest'; // Get from current URL or default
    const playerColor = currentParams.get('color') || playerConfig.color.toString(16); // Get from current URL or default player color
    const currentSpeed = playerConfig.speed; // Get from player config

    newParams.append('username', selfUsername);
    newParams.append('color', playerColor);
    newParams.append('speed', currentSpeed.toString());

    // 3. Forward specific parameters listed in exitPortalConfig.queryParamsToForward
    for (const key of exitPortalConfig.queryParamsToForward) {
        if (currentParams.has(key) && !newParams.has(key)) { // Avoid overwriting standard params if they are also in the list
            newParams.append(key, currentParams.get(key));
        }
    }

    // 4. Forward *all other* existing query params automatically (optional, but often useful)
    // for (const [key, value] of currentParams) {
    //     if (!newParams.has(key)) { // Don't overwrite already added params
    //         newParams.append(key, value);
    //     }
    // }

    const paramString = newParams.toString();
    return baseUrl + (paramString ? '?' + paramString : '');
}

function preloadNextPage(baseUrl) {
    if (!preloadFrame && !document.getElementById('preloadFrame')) { // Check both the variable and the DOM
        const nextPageUrl = buildNextPageUrl(baseUrl);
        console.log("Preloading next page:", nextPageUrl);

        const iframe = document.createElement('iframe');
        iframe.id = 'preloadFrame';
        iframe.style.display = 'none';
        iframe.src = nextPageUrl;
        // Add error handling for iframe loading if necessary
        iframe.onerror = () => {
            console.error("Failed to preload URL:", nextPageUrl);
            preloadFrame = null; // Allow trying again later
            iframe.remove();
        };
        document.body.appendChild(iframe);
        preloadFrame = iframe; // Store reference
    }
}

function redirectToNextPage(baseUrl) {
     const nextPageUrl = buildNextPageUrl(baseUrl);
     console.log("Redirecting to:", nextPageUrl);
     // Small delay can sometimes help ensure any final state is processed
     // setTimeout(() => {
         window.location.href = nextPageUrl;
     // }, 50); // 50ms delay - adjust or remove if not needed
}


// --- Utility Functions ---
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// --- Start ---
init();


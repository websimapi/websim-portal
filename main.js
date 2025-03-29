import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { initPlayer } from './player-controls.js';
import { subscribeToPortals, getPortalList } from './portal-manager.js'; // Import DB functions
import { createPortalVisuals, animatePortalParticles } from './portal-visuals.js'; // Import visual functions
import { checkPortalActivation } from './portal-activation.js'; // Import activation logic
import {
    playerConfig,
    DEFAULT_SPAWN_X, DEFAULT_SPAWN_Y, DEFAULT_SPAWN_Z, SPAWN_OFFSET_Z, // Import spawn constants
    sceneBackgroundColor, fogColor, fogDensity,
    ambientLightColor, ambientLightIntensity,
    directionalLightColor, directionalLightIntensity, directionalLightPosition,
    groundColor, groundSize,
    cameraVerticalOffset, cameraDistanceOffset, cameraFov, cameraNear, cameraFar,
    controlsDampingFactor,
    cameraFollowLerpFactor
} from './config.js';

let scene, camera, renderer, player, clock, controls, ground;
let updatePlayerMovement; // Function from player-controls

// Store portal related objects
let activePortalObjects = new Map(); // Map portalId -> THREE.Group
let currentPortalData = []; // Store the latest data list from DB
let isInitialPortalLoadComplete = false;
let isStartPortalMode = false; // Flag set based on URL param

// Store the desired camera offset (relative to player's local space initially)
const desiredCameraOffset = new THREE.Vector3(0, cameraVerticalOffset, cameraDistanceOffset);

function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(sceneBackgroundColor);
    const enableFog = true;
    if (enableFog) {
        scene.fog = new THREE.FogExp2(fogColor, fogDensity);
    }

    camera = new THREE.PerspectiveCamera(cameraFov, window.innerWidth / window.innerHeight, cameraNear, cameraFar);
    window.camera = camera; // Make camera global for portal label billboarding in portal-visuals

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
    ground.position.y = 0; // Place ground slightly below origin
    scene.add(ground);

    // --- Determine Player Spawn ---
    const urlParams = new URLSearchParams(window.location.search);
    isStartPortalMode = urlParams.has('portal'); // Check if we arrived via portal

    // Player initialization will happen AFTER initial portal data is loaded
    // See setupPortalsAndPlayer()

    // --- Initialize Controls (will target player later) ---
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = controlsDampingFactor;
    controls.autoRotate = false;
    // Initial camera position (arbitrary, will be updated)
    camera.position.set(DEFAULT_SPAWN_X, DEFAULT_SPAWN_Y + 20, DEFAULT_SPAWN_Z + 50);
    controls.target.set(DEFAULT_SPAWN_X, DEFAULT_SPAWN_Y, DEFAULT_SPAWN_Z);
    controls.update();

    // --- Subscribe to Portal Changes ---
    console.log("Subscribing to portal updates...");
    subscribeToPortals(handlePortalUpdate); // Call handlePortalUpdate when DB changes

    window.addEventListener('resize', onWindowResize, false);

    animate(); // Start render loop
}

// --- Portal Handling ---

function handlePortalUpdate(portalDataList) {
    console.log("Received portal update:", portalDataList);
    currentPortalData = portalDataList; // Store latest data

    const currentIds = new Set(portalDataList.map(p => p.id));
    const existingIds = new Set(activePortalObjects.keys());

    // Remove portals no longer in the list
    existingIds.forEach(id => {
        if (!currentIds.has(id)) {
            console.log("Removing portal:", id);
            const portalGroup = activePortalObjects.get(id);
            scene.remove(portalGroup);
            // TODO: Properly dispose of geometries, materials, textures
            activePortalObjects.delete(id);
        }
    });

    // Add new or update existing portals
    portalDataList.forEach(data => {
        if (!activePortalObjects.has(data.id)) {
            console.log("Creating portal visuals for:", data.id, data.label || '(no label)');
            try {
                const portalGroup = createPortalVisuals(data); // Use function from portal-visuals
                 // Ensure portal is not below ground if possible
                 const minY = (data.torusGeometry.radius + data.torusGeometry.tube) * Math.abs(Math.cos(data.rotation.x)) + 0.1; // Add buffer
                 portalGroup.position.y = Math.max(data.position.y, minY);

                scene.add(portalGroup);
                activePortalObjects.set(data.id, portalGroup);
            } catch (error) {
                console.error("Error creating portal visuals:", error, data);
            }
        } else {
            // TODO: Implement update logic if portal properties change (e.g., position, color)
            // For now, we only add/remove. Updates would require replacing/modifying the THREE.Group.
            // console.log("Portal already exists:", data.id);
            // Update position/rotation if needed (simple example)
            const portalGroup = activePortalObjects.get(data.id);
             if (!portalGroup.position.equals(new THREE.Vector3(data.position.x, data.position.y, data.position.z))) {
                 portalGroup.position.set(data.position.x, data.position.y, data.position.z);
                 console.log("Updated portal position:", data.id);
             }
             // Update config stored in userData
             portalGroup.userData.config = data;

        }
    });

    // Setup player only after the first load completes
    if (!isInitialPortalLoadComplete) {
        isInitialPortalLoadComplete = true;
        console.log("Initial portal load complete.");
        setupPortalsAndPlayer();
    }
     console.log("Active portal objects:", activePortalObjects.size);
}

// --- Player and Initial Setup ---
function setupPortalsAndPlayer() {
    let initialPlayerPosition = playerConfig.initialPosition.clone(); // Default spawn

    if (isStartPortalMode) {
        console.log("Start portal mode enabled. Finding corresponding start portal...");
        // Find the first start portal (no targetUrlBase) in the current data
        const startPortal = currentPortalData.find(p => !p.targetUrlBase);

        if (startPortal) {
            console.log("Found start portal:", startPortal.id, "at", startPortal.position);
            const portalPos = new THREE.Vector3(startPortal.position.x, startPortal.position.y, startPortal.position.z);
            const portalRotY = startPortal.rotation.y;

            // Calculate spawn offset based on portal's rotation
            const spawnOffset = new THREE.Vector3(0, 0, SPAWN_OFFSET_Z); // Offset along portal's local Z
            spawnOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), portalRotY); // Rotate offset

            const spawnPos = portalPos.add(spawnOffset);
            // Ensure player doesn't spawn below minimum altitude or portal base height
            const minY = Math.max(playerConfig.minAltitude, startPortal.position.y);
            initialPlayerPosition.set(spawnPos.x, minY, spawnPos.z);
            console.log("Spawning player relative to start portal at:", initialPlayerPosition);
        } else {
            console.warn("Start portal mode enabled, but no start portal found in DB data for this world. Using default spawn.");
             isStartPortalMode = false; // Disable mode if no portal found
        }
    } else {
        console.log("Start portal mode disabled. Spawning player at default position.");
    }

    // Ensure player starts at least at min altitude
    initialPlayerPosition.y = Math.max(initialPlayerPosition.y, playerConfig.minAltitude);


    // --- Initialize Player ---
    if (!player) { // Only initialize once
        const playerControlData = initPlayer(scene, playerConfig, initialPlayerPosition);
        player = playerControlData.player;
        updatePlayerMovement = playerControlData.updatePlayerMovement;
        console.log("Player initialized at:", player.position);

        // Set OrbitControls target after player is created
        const rotatedOffset = desiredCameraOffset.clone().applyQuaternion(player.quaternion);
        const initialCameraPosition = player.position.clone().add(rotatedOffset);
        camera.position.copy(initialCameraPosition);
        camera.lookAt(player.position);
        controls.target.copy(player.position);
        controls.update();
    } else {
        // If player already exists (e.g., re-running setup), just update position
        player.position.copy(initialPlayerPosition);
         controls.target.copy(player.position);
         controls.update();
    }
}


// --- Animation Loop ---
function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    const elapsedTime = clock.getElapsedTime();

    // Update player movement
    if (updatePlayerMovement && player) {
        updatePlayerMovement(delta, elapsedTime, camera);
    }

    // Make ground follow player horizontally
    if (player && ground) {
        ground.position.x = player.position.x;
        ground.position.z = player.position.z;
        // ground.position.y = -0.01; // Keep slightly below origin
    }

    // Update camera to follow player
    if (controls && player) {
        const rotatedOffset = desiredCameraOffset.clone().applyQuaternion(player.quaternion);
        const targetPosition = player.position.clone().add(rotatedOffset);

        // Smoothly interpolate camera position and target
        camera.position.lerp(targetPosition, cameraFollowLerpFactor);
        controls.target.lerp(player.position, cameraFollowLerpFactor);
        controls.update(); // Necessary if damping is enabled
    }

    // Animate particles for all active portals
    activePortalObjects.forEach(portalGroup => {
        const particleSystem = portalGroup.getObjectByName('particleSystem');
        const config = portalGroup.userData.config;
        if (particleSystem && config) {
            animatePortalParticles(particleSystem, elapsedTime, config, delta);
        }
         // Billboard labels
         portalGroup.children.forEach(child => {
             if (child.userData?.isBillboard && camera) {
                 child.quaternion.copy(camera.quaternion);
             }
         });
    });


    // Check for portal activation
     if (isInitialPortalLoadComplete && player) { // Only check after initial load and player exists
        checkPortalActivation(player, Array.from(activePortalObjects.values()), isStartPortalMode, playerConfig);
     }


    renderer.render(scene, camera);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// --- Start ---
init();
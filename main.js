import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { initPlayer } from './player-controls.js';
import { subscribeToPortals } from './portal-manager.js'; 
import { createPortalVisuals, animatePortalParticles } from './portal-visuals.js';
import { checkPortalActivation } from './portal-activation.js';
import {
    playerConfig,
    DEFAULT_SPAWN_X, DEFAULT_SPAWN_Y, DEFAULT_SPAWN_Z,
    SPAWN_OFFSET_Z, SPAWN_OFFSET_Y, 
    sceneBackgroundColor, fogColor, fogDensity,
    ambientLightColor, ambientLightIntensity,
    directionalLightColor, directionalLightIntensity, directionalLightPosition,
    groundColor, groundSize,
    cameraVerticalOffset, cameraDistanceOffset, cameraFov, cameraNear, cameraFar,
    controlsDampingFactor, cameraFollowLerpFactor,
    controlsMaxPolarAngle, controlsMinPolarAngle 
} from './config.js';

let scene, camera, renderer, player, clock, controls, ground;
let updatePlayerMovement; 

let activePortalObjects = new Map(); 
let currentPortalData = []; 
let isInitialPortalLoadComplete = false;
let isStartPortalSession = false; 

const desiredCameraOffset = new THREE.Vector3(0, cameraVerticalOffset, cameraDistanceOffset);
const cameraTargetPosition = new THREE.Vector3(); 
const controlsTargetPosition = new THREE.Vector3(); 

function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(sceneBackgroundColor);
    const enableFog = true;
    if (enableFog) {
        scene.fog = new THREE.FogExp2(fogColor, fogDensity);
    }

    camera = new THREE.PerspectiveCamera(cameraFov, window.innerWidth / window.innerHeight, cameraNear, cameraFar);
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio); 
    document.body.appendChild(renderer.domElement);

    clock = new THREE.Clock();

    const ambientLight = new THREE.AmbientLight(ambientLightColor, ambientLightIntensity);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(directionalLightColor, directionalLightIntensity);
    directionalLight.position.copy(directionalLightPosition);
    scene.add(directionalLight);

    const groundGeometry = new THREE.PlaneGeometry(groundSize, groundSize);
    const groundMaterial = new THREE.MeshStandardMaterial({ color: groundColor, side: THREE.DoubleSide });
    ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0; 
    scene.add(ground);

    const urlParams = new URLSearchParams(window.location.search);
    isStartPortalSession = urlParams.has('portal'); 
    console.log("Is start portal session?", isStartPortalSession);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false; 
    controls.enableDamping = true;
    controls.dampingFactor = controlsDampingFactor;
    controls.autoRotate = false;
    controls.maxPolarAngle = controlsMaxPolarAngle;
    controls.minPolarAngle = controlsMinPolarAngle;

    camera.position.set(DEFAULT_SPAWN_X, DEFAULT_SPAWN_Y + 20, DEFAULT_SPAWN_Z + 50);
    controls.target.set(DEFAULT_SPAWN_X, DEFAULT_SPAWN_Y, DEFAULT_SPAWN_Z);
    controls.update();

    console.log("Subscribing to portal updates...");
    subscribeToPortals(handlePortalUpdate); 

    window.addEventListener('resize', onWindowResize, false);

    animate(); 
}

function handlePortalUpdate(portalDataList) {
    console.log(`Received portal update: ${portalDataList.length} portals`);
    currentPortalData = portalDataList; 

    const currentIds = new Set(portalDataList.map(p => p.id));
    const existingIds = new Set(activePortalObjects.keys());

    existingIds.forEach(id => {
        if (!currentIds.has(id)) {
            console.log("Removing portal:", id);
            const portalGroup = activePortalObjects.get(id);
            if (portalGroup) {
                scene.remove(portalGroup);
                portalGroup.traverse(child => {
                    if (child.isMesh) {
                        child.geometry.dispose();
                        if (child.material.isMaterial) {
                            cleanMaterial(child.material);
                        } else {
                            for (const material of child.material) cleanMaterial(material);
                        }
                    }
                });
            }
            activePortalObjects.delete(id);
        }
    });

    portalDataList.forEach(data => {
        if (!activePortalObjects.has(data.id)) {
            console.log("Creating portal visuals for:", data.id, data.label || '(no label)');
            try {
                const portalGroup = createPortalVisuals(data);
                const minY = (data.torusGeometry.tube) * Math.abs(Math.sin(data.rotation.x)) + 0.1; 
                portalGroup.position.y = Math.max(data.position.y, minY);

                scene.add(portalGroup);
                activePortalObjects.set(data.id, portalGroup);
            } catch (error) {
                console.error("Error creating portal visuals:", error, data);
            }
        } else {
            const portalGroup = activePortalObjects.get(data.id);
            const needsUpdate = false;
            const targetPosition = new THREE.Vector3(data.position.x, data.position.y, data.position.z);
            const targetRotation = new THREE.Euler(data.rotation.x, data.rotation.y, data.rotation.z, 'YXZ'); 

            if (!portalGroup.position.equals(targetPosition)) {
                portalGroup.position.copy(targetPosition);
                needsUpdate = true;
            }
            if (!portalGroup.rotation.equals(targetRotation)) {
                portalGroup.rotation.copy(targetRotation);
                needsUpdate = true;
            }
            if (JSON.stringify(portalGroup.userData.config) !== JSON.stringify(data)) {
                portalGroup.userData.config = data;
                needsUpdate = true;
            }
            if(needsUpdate) {
                portalGroup.updateMatrixWorld(true);
            }
        }
    });

    if (!isInitialPortalLoadComplete && portalDataList !== undefined) { 
        isInitialPortalLoadComplete = true;
        console.log("Initial portal data processed.");
        setupPlayerAndInitialCamera(); 
    }
}

const cleanMaterial = material => {
    material.dispose();
    for (const key of Object.keys(material)) {
        const value = material[key];
        if (value && typeof value === 'object' && 'minFilter' in value) { 
            value.dispose();
        }
    }
};

function setupPlayerAndInitialCamera() {
    let initialPlayerPosition = playerConfig.initialPosition.clone(); 
    let initialPlayerRotationY = Math.PI; 

    if (isStartPortalSession) {
        console.log("Start portal session: Attempting to find corresponding start portal...");
        const startPortalData = currentPortalData.find(p => !p.targetUrlBase && p.refUrl);

        if (startPortalData) {
            console.log("Found start portal:", startPortalData.id, "at", startPortalData.position);
            const portalPos = new THREE.Vector3(startPortalData.position.x, startPortalData.position.y, startPortalData.position.z);
            const portalRotY = startPortalData.rotation.y; 

            const spawnOffset = new THREE.Vector3(0, 0, SPAWN_OFFSET_Z); 
            spawnOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), portalRotY); 

            const spawnPos = portalPos.add(spawnOffset);

            const spawnY = Math.max(playerConfig.minAltitude, portalPos.y + SPAWN_OFFSET_Y);

            initialPlayerPosition.set(spawnPos.x, spawnY, spawnPos.z);
            initialPlayerRotationY = portalRotY + Math.PI; 


            console.log("Spawning player relative to start portal at:", initialPlayerPosition, "Rotation Y:", initialPlayerRotationY);
        } else {
            console.warn("Start portal session, but no start portal found in DB data for this world. Using default spawn.");
            initialPlayerPosition.copy(playerConfig.initialPosition); 
            initialPlayerRotationY = Math.PI; 
        }
    } else {
        console.log("Standard session. Spawning player at default position.");
        initialPlayerPosition.copy(playerConfig.initialPosition); 
        initialPlayerRotationY = Math.PI; 
    }

    initialPlayerPosition.y = Math.max(initialPlayerPosition.y, playerConfig.minAltitude);


    if (!player) { 
        const playerControlData = initPlayer(scene, playerConfig, initialPlayerPosition);
        player = playerControlData.player;
        updatePlayerMovement = playerControlData.updatePlayerMovement;
        player.rotation.y = initialPlayerRotationY; 
        console.log("Player initialized at:", player.position);

        player.updateMatrixWorld(); 
        const rotatedOffset = desiredCameraOffset.clone().applyQuaternion(player.quaternion);
        const initialCameraPosition = player.position.clone().add(rotatedOffset);

        camera.position.copy(initialCameraPosition);
        controls.target.copy(player.position); 
        controls.update(); 
        console.log("Controls target set to player position.");

    } else {
        player.position.copy(initialPlayerPosition);
        player.rotation.y = initialPlayerRotationY;
        player.updateMatrixWorld();
    }
}

function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.05); 
    const elapsedTime = clock.getElapsedTime();

    if (updatePlayerMovement && player) {
        updatePlayerMovement(delta, elapsedTime, camera); 
    }

    if (player && ground) {
        ground.position.x = player.position.x;
        ground.position.z = player.position.z;
    }

    if (controls && player) {
        player.updateMatrixWorld(); 

        const rotatedOffset = desiredCameraOffset.clone().applyQuaternion(player.quaternion);
        cameraTargetPosition.copy(player.position).add(rotatedOffset);

        controlsTargetPosition.copy(player.position);

        camera.position.lerp(cameraTargetPosition, cameraFollowLerpFactor);
        controls.target.lerp(controlsTargetPosition, cameraFollowLerpFactor * 1.5);

        controls.update(); 
    }

    activePortalObjects.forEach(portalGroup => {
        const particleSystem = portalGroup.getObjectByName('particleSystem');
        const config = portalGroup.userData.config;
        if (particleSystem && config) {
            animatePortalParticles(particleSystem, elapsedTime, config, delta);
        }
        portalGroup.children.forEach(child => {
            if (child.userData?.isBillboard === true) {
                child.quaternion.copy(camera.quaternion);
            }
        });
    });

    if (isInitialPortalLoadComplete && player) { 
        checkPortalActivation(player, Array.from(activePortalObjects.values()), isStartPortalSession, playerConfig);
    }

    renderer.render(scene, camera);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio); 
}

init();
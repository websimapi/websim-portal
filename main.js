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
let updatePlayerMovement;

const desiredCameraOffset = new THREE.Vector3(0, cameraVerticalOffset, cameraDistanceOffset);

async function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(sceneBackgroundColor);
    const enableFog = true;
    if (enableFog) {
        scene.fog = new THREE.FogExp2(fogColor, fogDensity);
    }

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
    ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    scene.add(ground);

    await initPortalManager(scene);

    const urlParams = new URLSearchParams(window.location.search);
    const entryPortalId = urlParams.get('entryPortalId');
    let initialPlayerPosition = new THREE.Vector3(SPAWN_POINT_X, SPAWN_POINT_Y, SPAWN_POINT_Z);
    let playerSpawnedAtPortal = false;

    if (entryPortalId) {
        console.log(`Attempting to spawn player near entry portal ID: ${entryPortalId}`);
        await new Promise(resolve => setTimeout(resolve, 500));

        const entryPortalData = getPortalDataById(entryPortalId);
        if (entryPortalData) {
            console.log("Entry portal found, spawning player nearby.");
            const portalPos = new THREE.Vector3(entryPortalData.position.x, entryPortalData.position.y, entryPortalData.position.z);
            const portalRot = new THREE.Euler(entryPortalData.rotation.x, entryPortalData.rotation.y, entryPortalData.rotation.z);

            const spawnOffset = new THREE.Vector3(0, 0, SPAWN_OFFSET_Z);
            spawnOffset.applyEuler(portalRot);

            const spawnPos = portalPos.clone().add(spawnOffset);
            const spawnY = Math.max(spawnPos.y, playerConfig.minAltitude);
            initialPlayerPosition.set(spawnPos.x, spawnY, spawnPos.z);
            playerSpawnedAtPortal = true;
        } else {
            console.warn(`Entry portal ID ${entryPortalId} specified, but portal not found. Spawning at default location.`);
        }
    }

    const playerColorHex = urlParams.get('color');
    let finalPlayerColor = playerConfig.color;
    if (playerColorHex) {
        try {
            const colorStr = playerColorHex.startsWith('#') ? playerColorHex.substring(1) : playerColorHex;
            const parsedColor = parseInt(colorStr, 16);
            if (!isNaN(parsedColor)) {
                finalPlayerColor = parsedColor;
            } else {
                console.warn(`Invalid color parameter: ${playerColorHex}. Using default.`);
            }
        } catch (e) {
            console.warn(`Error parsing color parameter: ${playerColorHex}. Using default.`, e);
        }
    }
    const playerRuntimeConfig = { ...playerConfig, color: finalPlayerColor };

    const playerControlData = initPlayer(scene, playerRuntimeConfig, initialPlayerPosition);
    player = playerControlData.player;
    updatePlayerMovement = playerControlData.updatePlayerMovement;

    if (playerSpawnedAtPortal && entryPortalId) {
        const entryPortalData = getPortalDataById(entryPortalId);
        if (entryPortalData) {
            const portalCenter = new THREE.Vector3(entryPortalData.position.x, entryPortalData.position.y, entryPortalData.position.z);
            player.lookAt(player.position.clone().sub(portalCenter).add(player.position));
        }
    }

    const rotatedOffset = desiredCameraOffset.clone().applyQuaternion(player.quaternion);
    const initialCameraPosition = player.position.clone().add(rotatedOffset);
    camera.position.copy(initialCameraPosition);
    camera.lookAt(player.position);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(player.position);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = controlsDampingFactor;
    controls.autoRotate = false;
    controls.update();

    window.addEventListener('resize', onWindowResize, false);

    animate();
}

function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    const elapsedTime = clock.getElapsedTime();

    if (updatePlayerMovement && player) {
        updatePlayerMovement(delta, elapsedTime, camera);
    }

    if (player && ground) {
        ground.position.x = player.position.x;
        ground.position.z = player.position.z;
        ground.position.y = -0.01;
    }

    if (controls && player) {
        const rotatedOffset = desiredCameraOffset.clone().applyQuaternion(player.quaternion);
        const targetPosition = player.position.clone().add(rotatedOffset);

        camera.position.lerp(targetPosition, cameraFollowLerpFactor);
        controls.target.lerp(player.position, cameraFollowLerpFactor);

        controls.update();
    }

    animateAllPortals(elapsedTime, delta);

    if (player) {
        player.updateMatrixWorld();
        const playerBox = new THREE.Box3().setFromObject(player);
        const playerCenter = player.position.clone();
        const allPortals = getPortals();
        const urlParams = new URLSearchParams(window.location.search);
        const currentEntryPortalId = urlParams.get('entryPortalId');
        let foundNearPortal = false;

        allPortals.forEach((portalInfo, portalId) => {
            const portalData = portalInfo.data;
            const portalGroup = portalInfo.group;
            const portalBox = portalInfo.box;
            const portalCenter = portalGroup.position.clone();

            const interactionConfig = {
                ...defaultPortalInteraction,
                ...(portalData.interaction ?? {})
            };

            const distanceToPortal = playerCenter.distanceTo(portalCenter);

            if (portalData.targetUrl) {
                if (distanceToPortal < interactionConfig.activationDistance) {
                    foundNearPortal = true;
                    if (isNearPortalId !== portalId) {
                        clearPreload();
                        isNearPortalId = portalId;
                        console.log(`Near exit portal (${portalData.label?.text || portalId}), preloading...`);
                        preloadNextPage(portalData);
                    }

                    const collisionRequired = interactionConfig.collisionActivation;
                    const shouldActivate = !collisionRequired || playerBox.intersectsBox(portalBox);

                    if (shouldActivate) {
                        console.log(`Activating exit portal (${portalData.label?.text || portalId}).`);
                        redirectToNextPage(portalData);
                    }
                }
            } else if (portalData.refUrl && portalId === currentEntryPortalId) {
                if (distanceToPortal < interactionConfig.activationDistance) {
                    foundNearPortal = true;
                    if (entryPortalActivationTimer === null) {
                        console.log("Near designated entry portal, starting activation timer...");
                        entryPortalActivationTimer = setTimeout(() => {
                            console.log(`Activating entry portal. Redirecting back to: ${portalData.refUrl}`);
                            let url = portalData.refUrl;
                            if (!url.startsWith('http://') && !url.startsWith('https://')) {
                                url = 'https://' + url;
                            }

                            const returnParams = new URLSearchParams(window.location.search);
                            returnParams.set('portal', 'true');
                            returnParams.delete('entryPortalId');

                            const paramString = returnParams.toString();
                            const separator = url.includes('?') ? '&' : '?';
                            const finalUrl = url + (paramString ? separator + paramString : '');

                            console.log("Redirecting back to:", finalUrl);
                            window.location.href = finalUrl;

                            entryPortalActivationTimer = null;
                        }, interactionConfig.entryActivationDelay);
                    }
                } else if (entryPortalActivationTimer !== null) {
                    console.log("Moved away from entry portal, cancelling timer.");
                    clearTimeout(entryPortalActivationTimer);
                    entryPortalActivationTimer = null;
                }
            }
        });

        if (!foundNearPortal && isNearPortalId !== null) {
            console.log("Moved away from previously near portal.");
            clearPreload();
            isNearPortalId = null;
        }
    }

    renderer.render(scene, camera);
}

function buildNextPageUrl(targetPortalData) {
    const baseUrl = targetPortalData.targetUrl;
    if (!baseUrl) return null;

    const currentParams = new URLSearchParams(window.location.search);
    const newParams = new URLSearchParams();

    newParams.set('entryPortalId', targetPortalData.id);

    const selfUsername = currentParams.get('username') || 'Pilot';
    const playerColor = player.material.color.getHexString();
    newParams.set('username', selfUsername);
    newParams.set('color', `#${playerColor}`);

    const interactionConfig = {
        ...defaultPortalInteraction,
        ...(targetPortalData.interaction ?? {})
    };

    for (const key of interactionConfig.queryParamsToForward) {
        if (currentParams.has(key) && !newParams.has(key)) {
            newParams.append(key, currentParams.get(key));
        }
    }

    if (interactionConfig.forwardAllOtherParams) {
        for (const [key, value] of currentParams) {
            if (!newParams.has(key) && key !== 'entryPortalId') {
                newParams.append(key, value);
            }
        }
    }

    const paramString = newParams.toString();
    let finalUrl = baseUrl;
    if (finalUrl.endsWith('/')) {
        finalUrl = finalUrl.slice(0, -1);
    }
    const separator = finalUrl.includes('?') ? '&' : '?';
    return finalUrl + (paramString ? separator + paramString : '');
}

function preloadNextPage(targetPortalData) {
    if (!preloadFrame && !document.getElementById('preloadFrame')) {
        const nextPageUrl = buildNextPageUrl(targetPortalData);
        if (!nextPageUrl) {
            console.warn("Cannot preload, target URL is missing for portal:", targetPortalData.id);
            return;
        }
        console.log("Preloading next page:", nextPageUrl);

        try {
            const iframe = document.createElement('iframe');
            iframe.id = 'preloadFrame';
            iframe.style.position = 'absolute';
            iframe.style.width = '1px';
            iframe.style.height = '1px';
            iframe.style.opacity = '0.01';
            iframe.style.pointerEvents = 'none';
            iframe.style.left = '-10px';
            iframe.style.top = '-10px';
            iframe.setAttribute('aria-hidden', 'true');

            iframe.src = nextPageUrl;
            iframe.onerror = () => {
                console.error("Failed to preload URL (iframe error):", nextPageUrl);
                clearPreload();
            };
            iframe.onload = () => {
                console.log("Preload iframe loaded for:", nextPageUrl);
            };

            document.body.appendChild(iframe);
            preloadFrame = iframe;
        } catch (error) {
            console.error("Error creating preload iframe:", error);
            preloadFrame = null;
        }
    }
}

function clearPreload() {
    if (preloadFrame) {
        console.log("Removing preload iframe.");
        preloadFrame.remove();
        preloadFrame = null;
    }
}

function redirectToNextPage(targetPortalData) {
    const nextPageUrl = buildNextPageUrl(targetPortalData);
    if (!nextPageUrl) {
        console.error("Cannot redirect, target URL is missing for portal:", targetPortalData.id);
        return;
    }
    console.log("Redirecting to:", nextPageUrl);

    if (entryPortalActivationTimer !== null) {
        clearTimeout(entryPortalActivationTimer);
        entryPortalActivationTimer = null;
    }
    clearPreload();

    const interactionConfig = {
        ...defaultPortalInteraction,
        ...(targetPortalData.interaction ?? {})
    };
    const delay = interactionConfig.redirectionDelay;

    if (delay > 0) {
        console.log(`Redirecting in ${delay}ms...`);
        setTimeout(() => {
            window.location.href = nextPageUrl;
        }, delay);
    } else {
        window.location.href = nextPageUrl;
    }
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

init().catch(error => {
    console.error("Initialization failed:", error);
});
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { initPlayer } from './player-controls.js';
import {
    startPortalConfig,
    exitPortalConfig,
    playerConfig,
    SPAWN_POINT_X, SPAWN_POINT_Y, SPAWN_POINT_Z, SPAWN_OFFSET_Z,
    sceneBackgroundColor, fogColor, fogDensity, 
    ambientLightColor, ambientLightIntensity,
    directionalLightColor, directionalLightIntensity, directionalLightPosition,
    groundColor, groundSize,
    cameraVerticalOffset, cameraDistanceOffset, cameraFov, cameraNear, cameraFar,
    controlsDampingFactor,
    cameraFollowLerpFactor
} from './config.js';

let scene, camera, renderer, player, clock, controls, ground; 
let startPortalGroup, startPortalBox, startPortalParticles;
let exitPortalGroup, exitPortalBox, exitPortalParticles;
let startPortalActivationTimer = null;
let preloadFrame = null;
let isNearExitPortal = false;
let updatePlayerMovement;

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

    const urlParams = new URLSearchParams(window.location.search);
    startPortalConfig.enabled = urlParams.has('portal');
    let initialPlayerPosition;

    const initialPlayerY = Math.max(playerConfig.initialPosition.y, playerConfig.minAltitude);

    if (startPortalConfig.enabled) {
        console.log("Start portal enabled. Spawning player near portal.");
        const spawnOffset = new THREE.Vector3(0, 0, SPAWN_OFFSET_Z);
        spawnOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), startPortalConfig.rotation.y);
        const spawnPos = startPortalConfig.position.clone().add(spawnOffset);
        initialPlayerPosition = new THREE.Vector3(spawnPos.x, Math.max(startPortalConfig.position.y, playerConfig.minAltitude), spawnPos.z);
    } else {
        console.log("Start portal disabled (no 'portal' URL parameter). Player at default start.");
        initialPlayerPosition = new THREE.Vector3(playerConfig.initialPosition.x, initialPlayerY, playerConfig.initialPosition.z);
    }

    const playerControlData = initPlayer(scene, playerConfig, initialPlayerPosition);
    player = playerControlData.player;
    updatePlayerMovement = playerControlData.updatePlayerMovement;

    if (startPortalConfig.enabled) {
        startPortalGroup = createPortal(startPortalConfig);
        const minYStart = (startPortalConfig.torusGeometry.radius + startPortalConfig.torusGeometry.tube) * Math.abs(Math.cos(startPortalConfig.rotation.x)); 
        startPortalGroup.position.y = Math.max(startPortalConfig.position.y, minYStart);
        scene.add(startPortalGroup);
        startPortalParticles = startPortalGroup.getObjectByName('particleSystem');
        console.log("Start Portal created at:", startPortalGroup.position);
        startPortalBox = new THREE.Box3();
    }

    exitPortalGroup = createPortal(exitPortalConfig);
    const minYExit = (exitPortalConfig.torusGeometry.radius + exitPortalConfig.torusGeometry.tube) * Math.abs(Math.cos(exitPortalConfig.rotation.x));
    exitPortalGroup.position.y = Math.max(exitPortalConfig.position.y, minYExit);
    const label = createPortalLabel(exitPortalConfig.label);
    label.position.y = exitPortalConfig.label.yOffset;
    exitPortalGroup.add(label);
    scene.add(exitPortalGroup);
    exitPortalParticles = exitPortalGroup.getObjectByName('particleSystem');
    console.log("Exit Portal created at:", exitPortalGroup.position);
    exitPortalBox = new THREE.Box3();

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

function createPortal(config) {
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
    const baseColor = config.particleColor;
    const radius = config.torusGeometry.radius;
    const tube = config.torusGeometry.tube;
    const tubeSpread = tube * config.particleTubeSpreadFactor;
    const radiusSpread = tube * config.particleRadiusSpreadFactor;

    for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        const angle = Math.random() * Math.PI * 2;
        const particleRadiusOffset = (Math.random() - 0.5) * radiusSpread;
        const particleRadius = radius + particleRadiusOffset;

        positions[i3] = Math.cos(angle) * particleRadius;
        positions[i3 + 1] = Math.sin(angle) * particleRadius;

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

function createPortalLabel(labelConfig) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.width = labelConfig.canvasWidth;
    canvas.height = labelConfig.canvasHeight;

    context.fillStyle = 'rgba(0,0,0,0)'; 
    context.fillRect(0, 0, canvas.width, canvas.height);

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
        depthWrite: false 
    });
    const labelMesh = new THREE.Mesh(labelGeometry, labelMaterial);
    return labelMesh;
}

function animatePortalParticles(particleSystem, elapsedTime, config, delta) {
    if (!particleSystem) return;
    const positions = particleSystem.geometry.attributes.position.array;
    const count = positions.length / 3;

    const freq = config.particleOscillationFreq;
    const amp = config.particleOscillationAmplitude * config.particleAnimationSpeed; 
    const phase = config.particlePhaseMultiplier;
    const swirl = config.particleSwirlSpeed * config.particleAnimationSpeed * 100; 

    for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const timeOffset = elapsedTime * freq + i * phase;
        const originalX = positions[i3]; 
        const originalY = positions[i3+1];
        const originalRadius = Math.sqrt(originalX*originalX + originalY*originalY);
        if (originalRadius > 0.1) { 
            const scaleFactor = 1.0 + Math.sin(timeOffset) * amp * 0.1; 
        }
    }
    particleSystem.geometry.attributes.position.needsUpdate = true; 

    particleSystem.rotation.z += swirl * delta; 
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

    animatePortalParticles(startPortalParticles, elapsedTime, startPortalConfig, delta);
    animatePortalParticles(exitPortalParticles, elapsedTime, exitPortalConfig, delta);

    if (player) {
        player.updateMatrixWorld(); 
        const playerBox = new THREE.Box3().setFromObject(player); 
        const playerCenter = player.position.clone(); 

        if (startPortalConfig.enabled && startPortalGroup) {
            startPortalGroup.updateMatrixWorld(true); 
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
                            let url = refUrl;
                            if (!url.startsWith('http://') && !url.startsWith('https://')) {
                                url = 'https://' + url;
                            }

                            const newParams = new URLSearchParams();
                            newParams.append('portal', 'true'); 

                            for (const [key, value] of urlParams) {
                                if (key !== 'ref') {
                                    newParams.append(key, value);
                                }
                            }

                            const paramString = newParams.toString();
                            const separator = url.includes('?') ? '&' : '?';
                            const finalUrl = url + (paramString ? separator + paramString : '');

                            console.log("Redirecting to:", finalUrl);
                            window.location.href = finalUrl;

                        } else {
                            console.warn("Near start portal, timer expired, but no 'ref' URL parameter found. Cannot redirect.");
                        }
                        startPortalActivationTimer = null; 
                    }, startPortalConfig.activationDelay);
                }
            } else if (startPortalActivationTimer !== null) {
                console.log("Moved away from start portal, cancelling timer.");
                clearTimeout(startPortalActivationTimer);
                startPortalActivationTimer = null;
            }
        }

        if (exitPortalGroup) {
            exitPortalGroup.updateMatrixWorld(true);
            if (exitPortalConfig.collisionActivation) {
                exitPortalBox.setFromObject(exitPortalGroup); 
            }
            const exitPortalCenter = exitPortalGroup.position;
            const distanceToExit = playerCenter.distanceTo(exitPortalCenter);

            if (distanceToExit < exitPortalConfig.activationDistance) {
                if (!isNearExitPortal) {
                    isNearExitPortal = true;
                    console.log("Near exit portal, preloading next page...");
                    preloadNextPage(exitPortalConfig.targetUrlBase);
                }

                const shouldActivate = !exitPortalConfig.collisionActivation || playerBox.intersectsBox(exitPortalBox);

                if (shouldActivate) {
                    console.log("Activating exit portal.");
                    redirectToNextPage(exitPortalConfig.targetUrlBase);
                }
            } else {
                if (isNearExitPortal) {
                    console.log("Moved away from exit portal.");
                    isNearExitPortal = false;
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

    newParams.append('portal', 'true'); 

    const selfUsername = currentParams.get('username') || 'Pilot'; 
    const defaultColorString = '#' + playerConfig.color.toString(16).padStart(6, '0');
    const playerColor = currentParams.get('color') || defaultColorString;

    newParams.append('username', selfUsername);
    newParams.append('color', playerColor);

    for (const key of exitPortalConfig.queryParamsToForward) {
        if (currentParams.has(key) && !newParams.has(key)) { 
            newParams.append(key, currentParams.get(key));
        }
    }

    if (exitPortalConfig.forwardAllOtherParams) {
        for (const [key, value] of currentParams) {
            if (!newParams.has(key) && key !== 'portal' && key !== 'ref' ) {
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

function preloadNextPage(baseUrl) {
    if (!preloadFrame && !document.getElementById('preloadFrame')) { 
        const nextPageUrl = buildNextPageUrl(baseUrl);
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
                if(iframe.parentNode) {
                    iframe.remove(); 
                }
                preloadFrame = null; 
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

function redirectToNextPage(baseUrl) {
    const nextPageUrl = buildNextPageUrl(baseUrl);
    console.log("Redirecting to:", nextPageUrl);

    if (startPortalActivationTimer !== null) {
        clearTimeout(startPortalActivationTimer);
        startPortalActivationTimer = null;
    }
    if (preloadFrame) {
        preloadFrame.remove();
        preloadFrame = null;
    }

    if (exitPortalConfig.redirectionDelay > 0) {
        console.log(`Redirecting in ${exitPortalConfig.redirectionDelay}ms...`);
        setTimeout(() => {
            window.location.href = nextPageUrl;
        }, exitPortalConfig.redirectionDelay);
    } else {
        window.location.href = nextPageUrl; 
    }
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

init();
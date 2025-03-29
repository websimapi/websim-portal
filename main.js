import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'; 
import {
    startPortalConfig,
    exitPortalConfig,
    playerConfig,
    SPAWN_POINT_X, SPAWN_POINT_Y, SPAWN_POINT_Z,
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

    camera.position.set(player.position.x, player.position.y + cameraVerticalOffset, player.position.z + cameraDistanceOffset); 
    camera.lookAt(player.position);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(player.position); 
    controls.update();

    const urlParams = new URLSearchParams(window.location.search);
    startPortalConfig.enabled = urlParams.has('portal');

    if (startPortalConfig.enabled) {
        console.log("Start portal enabled.");
        player.position.set(SPAWN_POINT_X, playerConfig.size.height / 2, SPAWN_POINT_Z);
        camera.position.set(player.position.x, player.position.y + cameraVerticalOffset, player.position.z + cameraDistanceOffset); 
        controls.target.copy(player.position);
        controls.update();

        startPortalGroup = createPortal(startPortalConfig);
        const minYStart = startPortalConfig.torusGeometry.radius + startPortalConfig.torusGeometry.tube;
        startPortalGroup.position.y = Math.max(startPortalConfig.position.y, minYStart);
        scene.add(startPortalGroup);
        setTimeout(() => {
             if (startPortalGroup) {
                startPortalGroup.updateMatrixWorld(true); 
                startPortalBox = new THREE.Box3().setFromObject(startPortalGroup);
             }
        }, 0);
        startPortalParticles = startPortalGroup.getObjectByName('particleSystem');
    } else {
        console.log("Start portal disabled (no 'portal' URL parameter).");
    }

    exitPortalGroup = createPortal(exitPortalConfig);
    const minYExit = exitPortalConfig.torusGeometry.radius + exitPortalConfig.torusGeometry.tube;
    exitPortalGroup.position.y = Math.max(exitPortalConfig.position.y, minYExit);
    const label = createPortalLabel(exitPortalConfig.label);
    label.position.y = exitPortalConfig.label.yOffset;
    exitPortalGroup.add(label);
    scene.add(exitPortalGroup);
    setTimeout(() => {
        if (exitPortalGroup) {
            exitPortalGroup.updateMatrixWorld(true); 
            exitPortalBox = new THREE.Box3().setFromObject(exitPortalGroup);
        }
    }, 0);
    exitPortalParticles = exitPortalGroup.getObjectByName('particleSystem');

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
    const particleTubeSpreadFactor = 1.5; 
    const particleRadiusSpreadFactor = 2.0; 

    for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        const angle = Math.random() * Math.PI * 2;
        const particleRadiusOffset = (Math.random() - 0.5) * tube * particleRadiusSpreadFactor;
        const particleRadius = radius + particleRadiusOffset;

        positions[i3] = Math.cos(angle) * particleRadius; 
        positions[i3 + 1] = Math.sin(angle) * particleRadius; 
        const zSpreadScale = Math.sqrt(Math.max(0, 1 - Math.abs(particleRadiusOffset / (tube * particleRadiusSpreadFactor * 0.5)))); 
        positions[i3 + 2] = (Math.random() - 0.5) * tube * particleTubeSpreadFactor * zSpreadScale; 

        const minColorFactor = 0.8;
        const colorVariationRange = 0.2;
        const colorFactor = minColorFactor + Math.random() * colorVariationRange;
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

    return portalGroup;
}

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

function animatePortalParticles(particleSystem, elapsedTime, speedFactor) {
    if (!particleSystem) return;
    const positions = particleSystem.geometry.attributes.position.array;
    const count = positions.length / 3;
    const particleOscillationFreq = 5.0;
    const particlePhaseMultiplier = 0.5;
    const particleOscillationAmplitude = 0.1;
    const particleSwirlSpeed = 0.001;

    for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        positions[i3 + 2] += speedFactor * Math.sin(elapsedTime * particleOscillationFreq + i * particlePhaseMultiplier) * particleOscillationAmplitude;
    }
    particleSystem.geometry.attributes.position.needsUpdate = true;

    particleSystem.rotation.z += particleSwirlSpeed;
}

function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    const elapsedTime = clock.getElapsedTime();

    if (controls) controls.update();

    const moveDistance = 50 * delta; 
    player.position.y = (playerConfig.size.height / 2) + Math.sin(elapsedTime * 2) * 1;

    animatePortalParticles(startPortalParticles, elapsedTime, startPortalConfig.particleAnimationSpeed);
    animatePortalParticles(exitPortalParticles, elapsedTime, exitPortalConfig.particleAnimationSpeed);

    if (player) {
        player.updateMatrixWorld();
        const playerBox = new THREE.Box3().setFromObject(player);
        const playerCenter = playerBox.getCenter(new THREE.Vector3());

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
                            const finalUrl = url + (paramString ? '?' + paramString : '');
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

        if (exitPortalGroup && exitPortalBox) {
            const exitPortalCenter = exitPortalBox.getCenter(new THREE.Vector3());
            const distanceToExit = playerCenter.distanceTo(exitPortalCenter);

            if (distanceToExit < exitPortalConfig.activationDistance) {
                preloadNextPage(exitPortalConfig.targetUrlBase);

                const shouldActivate = !exitPortalConfig.collisionActivation || playerBox.intersectsBox(exitPortalBox);

                if (shouldActivate) {
                    console.log("Activating exit portal.");
                    redirectToNextPage(exitPortalConfig.targetUrlBase);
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

    const selfUsername = currentParams.get('username') || 'Guest'; 
    const playerColorString = '#' + playerConfig.color.toString(16).padStart(6, '0');
    const playerColor = currentParams.get('color') || playerColorString; 
    const currentSpeed = playerConfig.speed; 

    newParams.append('username', selfUsername);
    newParams.append('color', playerColor);
    newParams.append('speed', currentSpeed.toString());

    for (const key of exitPortalConfig.queryParamsToForward) {
        if (currentParams.has(key) && !newParams.has(key)) { 
            newParams.append(key, currentParams.get(key));
        }
    }

    const forwardAllOtherParams = true;
    if (forwardAllOtherParams) {
        for (const [key, value] of currentParams) {
            if (!newParams.has(key)) { 
                newParams.append(key, value);
            }
        }
    }

    const paramString = newParams.toString();
    return baseUrl + (paramString ? '?' + paramString : '');
}

function preloadNextPage(baseUrl) {
    if (!preloadFrame && !document.getElementById('preloadFrame')) { 
        const nextPageUrl = buildNextPageUrl(baseUrl);
        console.log("Preloading next page:", nextPageUrl);

        const iframe = document.createElement('iframe');
        iframe.id = 'preloadFrame';
        iframe.style.display = 'none';
        iframe.src = nextPageUrl;
        iframe.onerror = () => {
            console.error("Failed to preload URL:", nextPageUrl);
            preloadFrame = null; 
            if(iframe.parentNode) {
                 iframe.remove();
            }
        };
        document.body.appendChild(iframe);
        preloadFrame = iframe; 
    }
}

function redirectToNextPage(baseUrl) {
     const nextPageUrl = buildNextPageUrl(baseUrl);
     console.log("Redirecting to:", nextPageUrl);
     const redirectionDelay = 0; 
     if (redirectionDelay > 0) {
         setTimeout(() => {
             window.location.href = nextPageUrl;
         }, redirectionDelay);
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
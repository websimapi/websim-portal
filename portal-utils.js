import * as THREE from 'three';
import { WebsimSocket } from 'https://unpkg.com/@websim/socket-client@0.1.4/dist/index.mjs';
import { exitPortalConfig, startPortalConfig } from './config.js'; // Import configs

// --- Database Setup ---
const room = new WebsimSocket();
/* @tweakable Collection name for portal data */
const PORTAL_COLLECTION_TYPE = 'portal_v1';
const portalCollection = room.collection(PORTAL_COLLECTION_TYPE);

// Keep track of rendered portals to avoid duplicates on re-renders
const renderedPortalIds = new Set();
// Keep track of portals being created to avoid race conditions
const pendingPortalCreations = new Set();

// --- Portal Creation (Database) ---

/**
 * Creates a persistent record for an exit portal if one with the same targetUrlBase doesn't exist.
 * @param {object} config - The configuration object for the portal (like exitPortalConfig).
 * @param {THREE.Vector3} position - The position where the portal should be created.
 * @param {THREE.Euler} rotation - The rotation of the portal.
 * @returns {Promise<object|null>} The created portal record or null if duplicate.
 */
export async function createExitPortalRecord(config, position, rotation) {
    const targetUrl = config.targetUrlBase;
    if (!targetUrl || pendingPortalCreations.has(targetUrl)) {
        console.log(`Portal creation for ${targetUrl} already pending or invalid URL.`);
        return null; // Don't create if URL is missing or creation is pending
    }

    pendingPortalCreations.add(targetUrl);

    try {
        // Check for duplicates based on the base URL
        const existingPortals = portalCollection.filter({ targetUrlBase: targetUrl }).getList();

        if (existingPortals.length > 0) {
            console.log(`Portal with targetUrlBase ${targetUrl} already exists. Skipping creation.`);
            return existingPortals[0]; // Return the existing one
        }

        console.log(`Creating new portal record for ${targetUrl}`);
        const portalData = {
            type: PORTAL_COLLECTION_TYPE, // Ensure type is set if not using collection helper directly everywhere
            targetUrlBase: targetUrl,
            position: { x: position.x, y: position.y, z: position.z },
            rotation: { x: rotation.x, y: rotation.y, z: rotation.z },
            // Store relevant config details needed for rendering
            config: {
                torusGeometry: config.torusGeometry,
                torusMaterial: config.torusMaterial,
                innerGeometry: config.innerGeometry,
                innerMaterial: config.innerMaterial,
                label: config.label, // Include label config
                particleCount: config.particleCount,
                particleTubeSpreadFactor: config.particleTubeSpreadFactor,
                particleRadiusSpreadFactor: config.particleRadiusSpreadFactor,
                particleMaterial: config.particleMaterial,
                particleColor: config.particleColor,
                particleAnimationSpeed: config.particleAnimationSpeed,
                particleOscillationFreq: config.particleOscillationFreq,
                particleOscillationAmplitude: config.particleOscillationAmplitude,
                particleSwirlSpeed: config.particleSwirlSpeed,
                particlePhaseMultiplier: config.particlePhaseMultiplier,
                particleColorVariation: config.particleColorVariation,
                activationDistance: config.activationDistance,
                collisionActivation: config.collisionActivation,
                queryParamsToForward: config.queryParamsToForward,
                forwardAllOtherParams: config.forwardAllOtherParams,
                redirectionDelay: config.redirectionDelay,
            }
        };

        const newRecord = await portalCollection.create(portalData);
        console.log("Portal record created:", newRecord);
        return newRecord;

    } catch (error) {
        console.error("Error creating portal record:", error);
        return null;
    } finally {
        pendingPortalCreations.delete(targetUrl);
    }
}

// --- Portal Rendering (THREE.js) ---

/**
 * Creates a visual THREE.Group representation of a portal based on its data.
 * @param {object} portalData - The portal record from the database.
 * @returns {THREE.Group} The created portal group.
 */
export function createPortalMesh(portalData) {
    const config = portalData.config; // Use stored config
    const portalGroup = new THREE.Group();
    portalGroup.position.set(portalData.position.x, portalData.position.y, portalData.position.z);
    portalGroup.rotation.set(portalData.rotation.x, portalData.rotation.y, portalData.rotation.z);
    portalGroup.userData = { portalId: portalData.id, targetUrlBase: portalData.targetUrlBase, config: config }; // Store DB id and URL

    // Create Torus Ring
    const portalGeometry = new THREE.TorusGeometry(
        config.torusGeometry.radius, config.torusGeometry.tube,
        config.torusGeometry.radialSegments, config.torusGeometry.tubularSegments
    );
    const portalMaterial = new THREE.MeshPhongMaterial(config.torusMaterial);
    const portal = new THREE.Mesh(portalGeometry, portalMaterial);
    portalGroup.add(portal);

    // Create Inner Surface
    const portalInnerGeometry = new THREE.CircleGeometry(
        config.innerGeometry.radius, config.innerGeometry.segments
    );
    const portalInnerMaterial = new THREE.MeshBasicMaterial(config.innerMaterial);
    const portalInner = new THREE.Mesh(portalInnerGeometry, portalInnerMaterial);
    portalInner.name = "portalInner";
    portalGroup.add(portalInner);

    // Create Label (if config exists)
    if (config.label && config.label.text) {
        const label = createPortalLabel(config.label);
        label.position.y = config.label.yOffset || 20; // Use default if not set
        portalGroup.add(label);
    }


    // Create Particle System
    const particleCount = config.particleCount;
    const particles = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    // Make sure particleColor is a THREE.Color object
     const baseColor = config.particleColor instanceof THREE.Color
        ? config.particleColor
        : new THREE.Color(config.particleColor.r !== undefined ? `rgb(${Math.round(config.particleColor.r*255)}, ${Math.round(config.particleColor.g*255)}, ${Math.round(config.particleColor.b*255)})` : config.particleColor);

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
    particleSystem.name = "particleSystem"; // Name for easy access during animation
    portalGroup.add(particleSystem);

    portalGroup.updateMatrixWorld(true); // Ensure matrix is calculated

    return portalGroup;
}


/** Creates a text label mesh for a portal */
function createPortalLabel(labelConfig) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.width = labelConfig.canvasWidth || 512; // Use default if not set
    canvas.height = labelConfig.canvasHeight || 64;

    // Clear canvas (transparent background)
    context.fillStyle = 'rgba(0,0,0,0)';
    context.fillRect(0, 0, canvas.width, canvas.height);

    // Draw text
    context.fillStyle = labelConfig.fillStyle || '#FFFFFF'; // Default white
    context.font = labelConfig.font || 'bold 32px Arial'; // Default font
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(labelConfig.text, canvas.width / 2, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;

    const labelGeometry = new THREE.PlaneGeometry(labelConfig.planeWidth || 30, labelConfig.planeHeight || 5);
    const labelMaterial = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false // Don't obscure things behind the text
    });
    const labelMesh = new THREE.Mesh(labelGeometry, labelMaterial);
    return labelMesh;
}

/**
 * Animates the particles of a given portal system.
 */
export function animatePortalParticles(particleSystem, elapsedTime, config, delta) {
    if (!particleSystem || !config) return; // Ensure system and config exist
    const positions = particleSystem.geometry.attributes.position.array;
    const count = positions.length / 3;

    // Use animation parameters from the portal's specific config
    const freq = config.particleOscillationFreq;
    const amp = config.particleOscillationAmplitude * config.particleAnimationSpeed;
    const phase = config.particlePhaseMultiplier;
    const swirl = config.particleSwirlSpeed * config.particleAnimationSpeed * 100;

    // Example animation: oscillation and swirl (adjust as needed)
    for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        // Simplified oscillation - apply scaling or other effects here if desired
        // const timeOffset = elapsedTime * freq + i * phase;
        // const scaleFactor = 1.0 + Math.sin(timeOffset) * amp * 0.1;
        // Apply scaleFactor to positions[i3], positions[i3 + 1] ?
    }
    particleSystem.geometry.attributes.position.needsUpdate = true;

    // Apply swirl rotation around the portal's local Z axis
    particleSystem.rotation.z += swirl * delta;
}


// --- Portal Interaction & Redirection ---

/** Builds the redirection URL with forwarded parameters */
export function buildNextPageUrl(baseUrl, config) {
    const currentParams = new URLSearchParams(window.location.search);
    const newParams = new URLSearchParams();

    // Always add portal=true when going through an exit portal
    newParams.append('portal', 'true');
    // Add ref= pointing back to the current page's base URL
    const currentBaseUrl = window.location.origin + window.location.pathname;
    newParams.append('ref', currentBaseUrl);


    // Forward configured parameters
    for (const key of config.queryParamsToForward || []) {
        if (currentParams.has(key) && !newParams.has(key)) {
            newParams.append(key, currentParams.get(key));
        }
    }

    // Forward all other parameters if configured
    if (config.forwardAllOtherParams) {
        for (const [key, value] of currentParams) {
            // Avoid forwarding params already handled or control params
            if (!newParams.has(key) && key !== 'portal' && key !== 'ref' ) {
                newParams.append(key, value);
            }
        }
    }

    const paramString = newParams.toString();
    let finalUrl = baseUrl;
    // Ensure URL has protocol
    if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
        finalUrl = 'https://' + finalUrl;
    }
    // Clean trailing slash before adding params
    if (finalUrl.endsWith('/')) {
        finalUrl = finalUrl.slice(0, -1);
    }
    const separator = finalUrl.includes('?') ? '&' : '?';
    return finalUrl + (paramString ? separator + paramString : '');
}

let preloadFrame = null; // Keep track of the preload iframe

/** Preloads the next page in a hidden iframe */
export function preloadNextPage(baseUrl, config) {
    if (!preloadFrame && !document.getElementById('preloadFrame')) {
        const nextPageUrl = buildNextPageUrl(baseUrl, config);
        console.log("Preloading next page:", nextPageUrl);

        try {
            const iframe = document.createElement('iframe');
            iframe.id = 'preloadFrame';
            // Style to keep it hidden and non-interactive
            iframe.style.position = 'absolute';
            iframe.style.width = '1px';
            iframe.style.height = '1px';
            iframe.style.opacity = '0.01'; // Near zero opacity
            iframe.style.pointerEvents = 'none'; // Non-interactive
            iframe.style.left = '-10px'; // Position off-screen
            iframe.style.top = '-10px';
            iframe.setAttribute('aria-hidden', 'true'); // Accessibility

            iframe.src = nextPageUrl;
            iframe.onerror = () => {
                console.error("Failed to preload URL (iframe error):", nextPageUrl);
                if (iframe.parentNode) {
                    iframe.remove();
                }
                preloadFrame = null; // Clear reference on error
            };
            iframe.onload = () => {
                console.log("Preload iframe loaded for:", nextPageUrl);
                // Note: The content might not be fully rendered/interactive, but assets are likely fetched.
            };

            document.body.appendChild(iframe);
            preloadFrame = iframe; // Store reference
        } catch (error) {
            console.error("Error creating preload iframe:", error);
            preloadFrame = null;
        }
    }
}

/** Redirects the user to the next page */
export function redirectToNextPage(baseUrl, config) {
    const nextPageUrl = buildNextPageUrl(baseUrl, config);
    console.log("Redirecting to:", nextPageUrl);

    // Clean up preload frame if it exists
    if (preloadFrame) {
        preloadFrame.remove();
        preloadFrame = null;
    }

    const delay = config.redirectionDelay || 0;

    if (delay > 0) {
        console.log(`Redirecting in ${delay}ms...`);
        setTimeout(() => {
            window.location.href = nextPageUrl;
        }, delay);
    } else {
        window.location.href = nextPageUrl; // Immediate redirection
    }
}

// --- Database Subscription ---

/**
 * Subscribes to portal changes and updates the scene accordingly.
 * @param {THREE.Scene} scene - The main THREE.js scene.
 * @param {Function} onPortalAdded - Callback when a new portal mesh is added.
 * @param {Function} onPortalRemoved - Callback when a portal mesh is removed.
 */
export function subscribeToPortals(scene, onPortalAdded, onPortalRemoved) {
    console.log("Subscribing to portal updates...");

    const unsubscribe = portalCollection.subscribe((portals) => {
        console.log("Received portal update:", portals);
        const currentPortalIds = new Set(portals.map(p => p.id));

        // Remove portals that are no longer in the list
        renderedPortalIds.forEach(renderedId => {
            if (!currentPortalIds.has(renderedId)) {
                const portalToRemove = scene.getObjectByProperty('userData.portalId', renderedId);
                if (portalToRemove) {
                    console.log("Removing portal mesh:", renderedId);
                    scene.remove(portalToRemove);
                    // Clean up geometry and materials if necessary
                    if (portalToRemove.children) {
                         portalToRemove.traverse(child => {
                            if (child.geometry) child.geometry.dispose();
                            if (child.material) {
                                if (Array.isArray(child.material)) {
                                    child.material.forEach(m => m.dispose());
                                } else {
                                    child.material.dispose();
                                }
                            }
                        });
                    }
                    renderedPortalIds.delete(renderedId);
                    if (onPortalRemoved) onPortalRemoved(portalToRemove);
                }
            }
        });

        // Add new portals
        portals.forEach(portalData => {
            if (!renderedPortalIds.has(portalData.id)) {
                console.log("Adding portal mesh for:", portalData.id, portalData.targetUrlBase);
                try {
                     // --- Adjust portal position/rotation if needed before rendering ---
                    // Example: Ensure minimum Y based on geometry to prevent sinking
                    const config = portalData.config;
                    const minY = (config.torusGeometry.radius + config.torusGeometry.tube) * Math.abs(Math.cos(portalData.rotation.x || 0));
                    portalData.position.y = Math.max(portalData.position.y, minY);
                    // ---

                    const portalMesh = createPortalMesh(portalData);
                    scene.add(portalMesh);
                    renderedPortalIds.add(portalData.id);
                     if (onPortalAdded) onPortalAdded(portalMesh);
                } catch (error) {
                    console.error("Error creating portal mesh:", error, portalData);
                }
            } else {
                 // Optionally update existing portal positions/configs if needed
                 // const existingMesh = scene.getObjectByProperty('userData.portalId', portalData.id);
                 // if (existingMesh) {
                 //    existingMesh.position.set(portalData.position.x, portalData.position.y, portalData.position.z);
                 //    existingMesh.rotation.set(portalData.rotation.x, portalData.rotation.y, portalData.rotation.z);
                 //    // Update userData if config changed significantly?
                 // }
            }
        });
    });

    // Return the unsubscribe function
    return unsubscribe;
}

// Function to clear the preload iframe if the user moves away
export function clearPreloadFrame() {
    if (preloadFrame) {
        console.log("Clearing preload iframe.");
        preloadFrame.remove();
        preloadFrame = null;
    }
}
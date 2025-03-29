import * as THREE from 'three';
import {
    defaultPortalGeometry, defaultPortalMaterial, defaultParticleConfig,
    defaultLabelConfig, defaultPortalInteraction,
    defaultEntryPortalData, defaultExitPortalData
} from './config.js';

// --- Module State ---
const room = new WebsimSocket();
const portalCollection = room.collection('portal_v1'); // Use versioned collection name
let sceneRef = null;
const activePortals = new Map(); // Map<portalId, { group: THREE.Group, data: portalRecord, box: THREE.Box3 }>

// --- Portal Creation Functions ---

function createPortalMesh(portalData) {
    const portalGroup = new THREE.Group();
    portalGroup.position.set(portalData.position.x, portalData.position.y, portalData.position.z);
    portalGroup.rotation.set(portalData.rotation.x, portalData.rotation.y, portalData.rotation.z);

    // --- Torus Ring ---
    const torusGeo = new THREE.TorusGeometry(
        portalData.geometry?.radius ?? defaultPortalGeometry.radius,
        portalData.geometry?.tube ?? defaultPortalGeometry.tube,
        portalData.geometry?.radialSegments ?? defaultPortalGeometry.radialSegments,
        portalData.geometry?.tubularSegments ?? defaultPortalGeometry.tubularSegments
    );
    const torusMat = new THREE.MeshPhongMaterial({
        color: portalData.color ?? 0xffffff,
        emissive: portalData.color ?? 0xffffff,
        emissiveIntensity: portalData.material?.emissiveFactor ?? defaultPortalMaterial.emissiveFactor,
        transparent: true,
        opacity: portalData.material?.torusOpacity ?? defaultPortalMaterial.torusOpacity,
    });
    const portalTorus = new THREE.Mesh(torusGeo, torusMat);
    portalGroup.add(portalTorus);

    // --- Inner Circle ---
    const innerGeo = new THREE.CircleGeometry(
        portalData.geometry?.innerRadius ?? defaultPortalGeometry.innerRadius,
        portalData.geometry?.innerSegments ?? defaultPortalGeometry.innerSegments
    );
    const innerMat = new THREE.MeshBasicMaterial({
        color: portalData.color ?? 0xffffff,
        transparent: true,
        opacity: portalData.material?.innerOpacity ?? defaultPortalMaterial.innerOpacity,
        side: THREE.DoubleSide,
    });
    const portalInner = new THREE.Mesh(innerGeo, innerMat);
    portalInner.name = "portalInner";
    portalGroup.add(portalInner);

    // --- Particles ---
    const particles = createParticleSystem(portalData);
    if (particles) {
        portalGroup.add(particles);
    }

    // --- Label ---
    if (portalData.label && portalData.label.text) {
        const labelMesh = createPortalLabel(portalData.label, portalData.color);
        const yOffset = portalData.label.yOffset ?? defaultLabelConfig.yOffset;
        const portalRadius = portalData.geometry?.radius ?? defaultPortalGeometry.radius;
        labelMesh.position.y = yOffset; // Apply custom or default offset
        portalGroup.add(labelMesh);
    }

    portalGroup.userData = { portalId: portalData.id }; // Link group back to portal ID
    portalGroup.updateMatrixWorld(true); // Ensure matrix is updated for bounding box calculation

    return portalGroup;
}

function createParticleSystem(portalData) {
    const config = { ...defaultParticleConfig, ...(portalData.particles ?? {}) };
    const geometryConfig = { ...defaultPortalGeometry, ...(portalData.geometry ?? {}) };
    const baseColor = new THREE.Color(portalData.color ?? 0xffffff);

    const particleCount = config.count;
    const particles = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);

    const radius = geometryConfig.radius;
    const tube = geometryConfig.tube;
    const tubeSpread = tube * config.tubeSpreadFactor;
    const radiusSpread = tube * config.radiusSpreadFactor;

    for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        // Position on the torus surface + spread
        const mainAngle = Math.random() * Math.PI * 2; // Angle around the main ring
        const tubeAngle = Math.random() * Math.PI * 2; // Angle around the tube cross-section

        const particleRadiusOffset = (Math.random() - 0.5) * radiusSpread;
        const currentRadius = radius + particleRadiusOffset + Math.cos(tubeAngle) * tube * 0.5 * tubeSpread;
        const currentZOffset = Math.sin(tubeAngle) * tube * 0.5 * tubeSpread;

        positions[i3] = Math.cos(mainAngle) * currentRadius; // x
        positions[i3 + 1] = Math.sin(mainAngle) * currentRadius; // y
        positions[i3 + 2] = currentZOffset; // z

        // Color variation
        const minColorFactor = 1.0 - config.colorVariation;
        const colorFactor = minColorFactor + Math.random() * config.colorVariation;
        colors[i3] = baseColor.r * colorFactor;
        colors[i3 + 1] = baseColor.g * colorFactor;
        colors[i3 + 2] = baseColor.b * colorFactor;
    }

    particles.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particles.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const particleMaterial = new THREE.PointsMaterial({
        size: config.size,
        vertexColors: true,
        transparent: true,
        opacity: config.opacity,
        blending: THREE.AdditiveBlending, // Nicer effect for overlapping particles
        depthWrite: false, // Prevent particles obscuring things behind them
    });

    const particleSystem = new THREE.Points(particles, particleMaterial);
    particleSystem.name = "particleSystem"; // For retrieval during animation
    return particleSystem;
}

function createPortalLabel(labelData, portalColor) {
    const config = { ...defaultLabelConfig, ...labelData };
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.width = config.canvasWidth;
    canvas.height = config.canvasHeight;

    // Transparent background
    context.fillStyle = 'rgba(0,0,0,0)';
    context.fillRect(0, 0, canvas.width, canvas.height);

    // Text Style
    context.fillStyle = labelData.fillStyle ?? `#${(portalColor ?? 0xffffff).toString(16).padStart(6, '0')}`; // Use portal color if fillStyle not specified
    context.font = config.font;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(config.text, canvas.width / 2, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;

    const labelGeometry = new THREE.PlaneGeometry(config.planeWidth, config.planeHeight);
    const labelMaterial = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false
    });
    const labelMesh = new THREE.Mesh(labelGeometry, labelMaterial);
    return labelMesh;
}


// --- Portal Update and Animation ---

function updatePortalsInScene(portalRecords) {
    if (!sceneRef) return;
    console.log("Updating portals in scene:", portalRecords.length);

    const currentPortalIds = new Set(activePortals.keys());
    const newPortalIds = new Set();

    for (const portalData of portalRecords) {
        newPortalIds.add(portalData.id);

        if (activePortals.has(portalData.id)) {
            // Portal exists, update it (simple remove/add for now)
            // TODO: Implement more granular updates (position, color, etc.) if needed for performance
            const existing = activePortals.get(portalData.id);
            sceneRef.remove(existing.group);
            activePortals.delete(portalData.id);

            const newGroup = createPortalMesh(portalData);
            sceneRef.add(newGroup);
            const newBox = new THREE.Box3().setFromObject(newGroup);
            activePortals.set(portalData.id, { group: newGroup, data: portalData, box: newBox });
             console.log(`Portal updated: ${portalData.label?.text || portalData.id}`);

        } else {
            // New portal, create and add it
            const portalGroup = createPortalMesh(portalData);
            sceneRef.add(portalGroup);
            const portalBox = new THREE.Box3().setFromObject(portalGroup);
            activePortals.set(portalData.id, { group: portalGroup, data: portalData, box: portalBox });
            console.log(`Portal added: ${portalData.label?.text || portalData.id}`);
        }
    }

    // Remove portals that are no longer in the database
    for (const portalId of currentPortalIds) {
        if (!newPortalIds.has(portalId)) {
            const portalToRemove = activePortals.get(portalId);
            if (portalToRemove) {
                sceneRef.remove(portalToRemove.group);
                activePortals.delete(portalId);
                console.log(`Portal removed: ${portalToRemove.data.label?.text || portalId}`);
            }
        }
    }

    // Update bounding boxes after potential position changes
    for (const portal of activePortals.values()) {
        portal.group.updateMatrixWorld(true);
        portal.box.setFromObject(portal.group);
    }
}


function animatePortalParticles(particleSystem, portalData, elapsedTime, delta) {
    if (!particleSystem) return;

    const config = { ...defaultParticleConfig, ...(portalData.particles ?? {}) };
    const positions = particleSystem.geometry.attributes.position.array;
    const count = positions.length / 3;

    const freq = config.oscillationFreq;
    const amp = config.oscillationAmplitude * config.animationSpeed;
    const phase = config.phaseMultiplier;
    const swirl = config.swirlSpeed * config.animationSpeed * 100; // Scale swirl for noticeable effect

    for (let i = 0; i < count; i++) {
        // Apply oscillation/pulsing (Example: scale radius slightly)
        // More complex animations can be added here
        // const i3 = i * 3;
        // const timeOffset = elapsedTime * freq + i * phase;
        // const scaleFactor = 1.0 + Math.sin(timeOffset) * amp;
        // // Example: Modify positions based on scaleFactor (be careful with this)
    }
    // particleSystem.geometry.attributes.position.needsUpdate = true; // Uncomment if positions are modified

    // Apply swirl rotation
    particleSystem.rotation.z += swirl * delta;
}

export function animateAllPortals(elapsedTime, delta) {
    for (const portal of activePortals.values()) {
        const particleSystem = portal.group.getObjectByName('particleSystem');
        if (particleSystem) {
            animatePortalParticles(particleSystem, portal.data, elapsedTime, delta);
        }
    }
}

// --- Initialization and Public API ---

// Function to create default portals if none exist
async function ensureDefaultPortals() {
    const existingPortals = portalCollection.getList();
    if (existingPortals.length === 0) {
        console.log("No portals found in DB, creating defaults...");
        try {
            await portalCollection.create(defaultEntryPortalData);
            await portalCollection.create(defaultExitPortalData);
            console.log("Default portals created.");
        } catch (error) {
            console.error("Error creating default portals:", error);
        }
    } else {
         console.log(`Found ${existingPortals.length} portals in DB.`);
    }
}

export async function initPortalManager(scene) {
    if (!scene) {
        console.error("Portal Manager requires a THREE.Scene object.");
        return;
    }
    sceneRef = scene;

    // Check and potentially create default portals on initialization
    await ensureDefaultPortals();

    // Subscribe to portal changes
    portalCollection.subscribe(updatePortalsInScene);

    // Initial load
    updatePortalsInScene(portalCollection.getList());
    console.log("Portal Manager Initialized.");
}

export function getPortals() {
    // Return a copy or immutable version if needed, for now return the map directly
    return activePortals;
}

export function getPortalDataById(portalId) {
    return activePortals.get(portalId)?.data || null;
}
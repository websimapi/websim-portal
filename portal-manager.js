import * as THREE from 'three';
import { WebsimSocket } from 'https://websim.ai/websim.js'; 
import {
    defaultPortalGeometry, defaultPortalMaterial, defaultParticleConfig,
    defaultLabelConfig, defaultPortalInteraction,
    defaultEntryPortalData, defaultExitPortalData
} from './config.js';

// --- Module State ---
const room = new WebsimSocket();
const portalCollection = room.collection('portal_v1'); 
let sceneRef = null;
const activePortals = new Map(); 

// --- Portal Creation Functions ---

function createPortalMesh(portalData) {
    const portalGroup = new THREE.Group();
    portalGroup.position.set(portalData.position.x, portalData.position.y, portalData.position.z);
    portalGroup.rotation.set(
        THREE.MathUtils.degToRad(portalData.rotation?.x ?? 0),
        THREE.MathUtils.degToRad(portalData.rotation?.y ?? 0),
        THREE.MathUtils.degToRad(portalData.rotation?.z ?? 0)
     );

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

    const particles = createParticleSystem(portalData);
    if (particles) {
        portalGroup.add(particles);
    }

    if (portalData.label && portalData.label.text) {
        const labelMesh = createPortalLabel(portalData.label, portalData.color);
        const yOffset = portalData.label.yOffset ?? defaultLabelConfig.yOffset;
        labelMesh.position.y = yOffset;
        portalGroup.add(labelMesh);
    }

    portalGroup.userData = { portalId: portalData.id }; 
    portalGroup.updateMatrixWorld(true);
    const portalBox = new THREE.Box3().setFromObject(portalGroup);
    activePortals.set(portalData.id, { group: portalGroup, data: portalData, box: portalBox });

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
        const mainAngle = Math.random() * Math.PI * 2; 
        const tubeAngle = Math.random() * Math.PI * 2; 

        const torusX = Math.cos(mainAngle) * radius;
        const torusY = Math.sin(mainAngle) * radius;

        const tubeOffsetX = Math.cos(tubeAngle) * tube * 0.5 * tubeSpread;
        const tubeOffsetZ = Math.sin(tubeAngle) * tube * 0.5 * tubeSpread; 

        const finalX = torusX + Math.cos(mainAngle) * tubeOffsetX;
        const finalY = torusY + Math.sin(mainAngle) * tubeOffsetX;
        const finalZ = tubeOffsetZ; 

        const radialOffset = (Math.random() - 0.5) * radiusSpread;
        const radialFactor = (radius + radialOffset) / radius;

        positions[i3]     = finalX * radialFactor;
        positions[i3 + 1] = finalY * radialFactor;
        positions[i3 + 2] = finalZ; 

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
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });

    const particleSystem = new THREE.Points(particles, particleMaterial);
    particleSystem.name = "particleSystem";
    return particleSystem;
}

function createPortalLabel(labelData, portalColor) {
    const config = { ...defaultLabelConfig, ...labelData };
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.width = config.canvasWidth;
    canvas.height = config.canvasHeight;

    context.fillStyle = 'rgba(0,0,0,0)';
    context.fillRect(0, 0, canvas.width, canvas.height);

    const hexColor = `#${(new THREE.Color(labelData.fillStyle ?? portalColor ?? 0xffffff)).getHexString()}`;
    context.fillStyle = hexColor;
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
    labelMesh.rotation.y = Math.PI;
    return labelMesh;
}

// --- Portal Update and Animation ---

function updatePortalsInScene(portalRecords) {
    if (!sceneRef) return;
    console.log(`[PortalManager] Syncing ${portalRecords.length} portal records...`);

    const currentPortalIds = new Set(activePortals.keys());
    const newPortalIds = new Set();
    let added = 0, updated = 0, removed = 0;

    for (const portalData of portalRecords) {
        if (!portalData || !portalData.id) {
             console.warn("[PortalManager] Received invalid portal data:", portalData);
             continue;
        }
        newPortalIds.add(portalData.id);

        const existing = activePortals.get(portalData.id);

        if (existing) {
            const existingPos = existing.group.position;
            const newPos = portalData.position;
            if (existingPos.x !== newPos.x || existingPos.y !== newPos.y || existingPos.z !== newPos.z) {
                 console.log(`[PortalManager] Updating portal: ${portalData.label?.text || portalData.id}`);
                sceneRef.remove(existing.group);
                const newGroup = createPortalMesh(portalData); 
                sceneRef.add(newGroup);
                updated++;
            } else {
            }
        } else {
            console.log(`[PortalManager] Adding portal: ${portalData.label?.text || portalData.id}`);
            const portalGroup = createPortalMesh(portalData); 
            sceneRef.add(portalGroup);
            added++;
        }
    }

    for (const portalId of currentPortalIds) {
        if (!newPortalIds.has(portalId)) {
            const portalToRemove = activePortals.get(portalId);
            if (portalToRemove) {
                console.log(`[PortalManager] Removing portal: ${portalToRemove.data.label?.text || portalId}`);
                sceneRef.remove(portalToRemove.group);
                activePortals.delete(portalId);
                removed++;
            }
        }
    }

     if (added > 0 || updated > 0 || removed > 0) {
        console.log(`[PortalManager] Sync complete: ${added} added, ${updated} updated, ${removed} removed. Active: ${activePortals.size}`);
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
    const swirl = config.swirlSpeed * config.animationSpeed * 100; 

    for (let i = 0; i < count; i++) {
        const i3 = i * 3;
    }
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

async function ensureDefaultPortals() {
    try {
        await new Promise(resolve => setTimeout(resolve, 500));
        const existingPortals = portalCollection.getList();

        if (existingPortals.length === 0) {
            console.log("[PortalManager] No portals found in DB, creating defaults...");
            await portalCollection.create(defaultEntryPortalData);
            console.log("[PortalManager] Default Entry portal created request sent.");
            await portalCollection.create(defaultExitPortalData);
            console.log("[PortalManager] Default Exit portal created request sent.");
        } else {
             console.log(`[PortalManager] Found ${existingPortals.length} portals in DB on initial check.`);
        }
    } catch (error) {
        console.error("[PortalManager] Error ensuring default portals:", error);
    }
}

export async function initPortalManager(scene) {
    if (!scene) {
        console.error("[PortalManager] Requires a THREE.Scene object.");
        return;
    }
    sceneRef = scene;
    console.log("[PortalManager] Initializing...");

    await ensureDefaultPortals();

    portalCollection.subscribe(updatePortalsInScene);

    const initialList = portalCollection.getList();
    console.log(`[PortalManager] Initial portal list length: ${initialList.length}`);
    updatePortalsInScene(initialList); 

    console.log("[PortalManager] Initialized and subscribed to portal changes.");
}

export function getPortals() {
    return activePortals;
}

export function getPortalDataById(portalId) {
    return activePortals.get(portalId)?.data || null;
}
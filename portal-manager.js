import * as THREE from 'three';
import { WebsimSocket } from '/websim/websim-socket.js';

const room = new WebsimSocket();
const PORTAL_COLLECTION_TYPE = 'portal_v1'; // Increment version if schema changes significantly

// Store the current world ID once
let currentWorldId = null;
WebsimSocket.getWorldInfo().then(info => {
    currentWorldId = info.id;
    console.log("Current World ID:", currentWorldId);
});

/* @tweakable Default portal configuration used when creating new portals or if DB data is missing fields */
export const defaultPortalData = {
    worldId: () => currentWorldId, // Function to ensure it gets the ID when needed
    position: { x: 0, y: 10, z: -100 },
    rotation: { x: 0, y: 0, z: 0 },
    color: 0x00ffff, // Cyan default
    label: 'PORTAL',
    targetUrlBase: null, // If null, it's a start portal
    refUrl: null, // Only used by start portals
    activationDistance: 50,
    collisionActivation: true,
    torusGeometry: { radius: 15, tube: 2, radialSegments: 16, tubularSegments: 100 },
    innerGeometry: { radius: 13, segments: 32 },
    particleConfig: {
        count: 500, // Reduced default
        tubeSpreadFactor: 1.5,
        radiusSpreadFactor: 2.0,
        size: 0.2,
        animationSpeed: 0.05,
        oscillationFreq: 5.0,
        oscillationAmplitude: 0.1,
        swirlSpeed: 0.001,
        phaseMultiplier: 0.5,
        colorVariation: 0.2
    },
    queryParamsToForward: ['username', 'color'],
    forwardAllOtherParams: true,
    activationDelay: 5000, // ms for start portal
    redirectionDelay: 0, // ms for exit portal
};

// Function to merge default values with actual data
function mergeWithDefaults(portalData) {
    const data = { ...portalData }; // Clone
    for (const key in defaultPortalData) {
        if (data[key] === undefined || data[key] === null) {
            if (typeof defaultPortalData[key] === 'function') {
                data[key] = defaultPortalData[key]();
            } else if (typeof defaultPortalData[key] === 'object' && defaultPortalData[key] !== null && !Array.isArray(defaultPortalData[key])) {
                // Deep merge for nested objects like geometry, particleConfig
                data[key] = { ...defaultPortalData[key], ...(data[key] || {}) };
                // Further deep merge for nested objects within the first level (e.g., particleConfig)
                for (const subKey in defaultPortalData[key]) {
                    if (typeof defaultPortalData[key][subKey] === 'object' && defaultPortalData[key][subKey] !== null && !Array.isArray(defaultPortalData[key][subKey])) {
                        data[key][subKey] = { ...defaultPortalData[key][subKey], ...(data[key][subKey] || {}) };
                    } else if (data[key][subKey] === undefined || data[key][subKey] === null) {
                        data[key][subKey] = defaultPortalData[key][subKey];
                    }
                }
            } else {
                data[key] = defaultPortalData[key];
            }
        } else {
            // Ensure nested objects also get defaults applied correctly
            if (typeof data[key] === 'object' && data[key] !== null && !Array.isArray(data[key]) && defaultPortalData[key]) {
                for (const subKey in defaultPortalData[key]) {
                    if (data[key][subKey] === undefined || data[key][subKey] === null) {
                        data[key][subKey] = defaultPortalData[key][subKey];
                    }
                }
            }
        }
    }
    // Ensure worldId is set
    if (!data.worldId) {
        data.worldId = currentWorldId;
    }
    return data;
}

/**
 * Fetches the list of portals for the current world.
 * Returns an array of portal data objects, merged with defaults.
 * Can return an empty array while loading.
 */
export function getPortalList() {
    if (!currentWorldId) return []; // Wait for world ID
    const portals = room.collection(PORTAL_COLLECTION_TYPE)
        .filter({ worldId: currentWorldId })
        .getList();
    // Reverse is needed because getList returns newest first
    return portals.map(mergeWithDefaults).reverse();
}

/**
 * Subscribes to changes in the portal list for the current world.
 * The callback function will receive the updated list of portals (merged with defaults).
 * Returns the unsubscribe function.
 */
export function subscribeToPortals(callback) {
    if (!currentWorldId) {
        // Wait for worldId before subscribing
        return WebsimSocket.getWorldInfo().then(info => {
            currentWorldId = info.id;
            console.log("World ID obtained, subscribing to portals:", currentWorldId);
            const filter = room.collection(PORTAL_COLLECTION_TYPE).filter({ worldId: currentWorldId });
            const unsubscribe = filter.subscribe((portals) => {
                // Reverse is needed because getList/subscribe returns newest first
                callback(portals.map(mergeWithDefaults).reverse());
            });
            // Trigger initial fetch for the callback
            callback(filter.getList().map(mergeWithDefaults).reverse());
            return unsubscribe;
        });

    } else {
        console.log("Subscribing to portals for world:", currentWorldId);
        const filter = room.collection(PORTAL_COLLECTION_TYPE).filter({ worldId: currentWorldId });
        const unsubscribe = filter.subscribe((portals) => {
            // Reverse is needed because getList/subscribe returns newest first
            callback(portals.map(mergeWithDefaults).reverse());
        });
        // Trigger initial fetch for the callback
        callback(filter.getList().map(mergeWithDefaults).reverse());
        return unsubscribe;
    }

}

/**
 * Creates a new portal record in the database.
 * @param {object} portalData - Initial data for the portal. Defaults will be merged.
 * @returns {Promise<object>} The created portal record.
 */
export async function createPortalRecord(portalData) {
    if (!currentWorldId) {
        await WebsimSocket.getWorldInfo().then(info => { currentWorldId = info.id; });
        if (!currentWorldId) throw new Error("Could not get world ID to create portal.");
    }
    const dataToCreate = mergeWithDefaults({ ...portalData, worldId: currentWorldId });

    // Convert THREE vectors/eulers back to plain objects if they were passed in
    if (dataToCreate.position instanceof THREE.Vector3) {
        dataToCreate.position = { x: dataToCreate.position.x, y: dataToCreate.position.y, z: dataToCreate.position.z };
    }
    if (dataToCreate.rotation instanceof THREE.Euler) {
        dataToCreate.rotation = { x: dataToCreate.rotation.x, y: dataToCreate.rotation.y, z: dataToCreate.rotation.z };
    }

    console.log("Creating portal record:", dataToCreate);
    try {
        const record = await room.collection(PORTAL_COLLECTION_TYPE).create(dataToCreate);
        console.log("Portal record created:", record);
        return record;
    } catch (error) {
        console.error("Error creating portal record:", error);
        throw error;
    }
}

// --- Helper functions (example of how you might add portals for testing) ---

export async function createDefaultStartPortal() {
    const startData = {
        ...defaultPortalData,
        position: { x: 0, y: 10, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        color: 0xff0000,
        label: "START",
        targetUrlBase: null, // Makes it a start portal
        refUrl: 'portal--api.on.websim.ai', // Example ref URL
        worldId: currentWorldId // Ensure it has the correct world ID
    };
    // Check if a start portal already exists for this world
    const existingPortals = getPortalList();
    const hasStartPortal = existingPortals.some(p => p.worldId === currentWorldId && !p.targetUrlBase);
    if (!hasStartPortal) {
        console.log("No start portal found for this world, creating default one...");
        return createPortalRecord(startData);
    } else {
        console.log("Start portal already exists for this world.");
        return null; // Or return the existing one if needed
    }
}

export async function createDefaultExitPortal() {
    const exitData = {
        ...defaultPortalData,
        position: { x: 0, y: 10, z: -200 },
        rotation: { x: 0, y: 0, z: 0 },
        color: 0x00ff00,
        label: "EXIT",
        targetUrlBase: 'https://portal.pieter.com', // Makes it an exit portal
        refUrl: null,
        worldId: currentWorldId // Ensure it has the correct world ID
    };
    // Check if an exit portal already exists for this world (you might want more specific checks)
    const existingPortals = getPortalList();
    const hasExitPortal = existingPortals.some(p => p.worldId === currentWorldId && p.targetUrlBase === exitData.targetUrlBase);
    if (!hasExitPortal) {
        console.log("No matching exit portal found, creating default one...");
        return createPortalRecord(exitData);
    } else {
        console.log("Exit portal already exists for this world.");
        return null;
    }
}

// Optional: Add a function to easily add portals via console for debugging
window.debugCreatePortal = createPortalRecord;
window.debugCreateDefaultStart = createDefaultStartPortal;
window.debugCreateDefaultExit = createDefaultExitPortal;

console.log("Portal Manager initialized. Use debugCreatePortal({...}), debugCreateDefaultStart(), or debugCreateDefaultExit() in console.");
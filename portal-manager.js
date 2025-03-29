import * as THREE from 'three';
import { WebsimSocket } from '/websim/websim-socket.js';

const room = new WebsimSocket();
const PORTAL_COLLECTION_TYPE = 'portal_v1'; // Increment version if schema changes significantly

// Store the current world ID once fetched
let currentWorldId = null;
let worldInfoPromise = WebsimSocket.getWorldInfo().then(info => {
    currentWorldId = info.id;
    console.log("Current World ID:", currentWorldId);
    return currentWorldId; // Return ID for chaining if needed
}).catch(err => {
    console.error("Failed to get world info:", err);
    // Handle error appropriately, maybe retry or disable DB functionality
    return null;
});

/* @tweakable Default portal configuration used when creating new portals or if DB data is missing fields */
export const defaultPortalData = {
    worldId: () => currentWorldId, // Function to ensure it gets the latest ID when called
    position: { x: 0, y: 10, z: -100 },
    rotation: { x: 0, y: 0, z: 0 }, // Euler angles (radians)
    color: 0x00ffff, // Cyan default (hex number)
    label: 'PORTAL',
    targetUrlBase: null, // If null, it's a start portal (requires refUrl)
    refUrl: null, // URL to return to (only used by start portals)
    /* @tweakable Default distance from portal center to trigger activation */
    activationDistance: 40, // Reduced default distance
    // collisionActivation: false, // Simplified: using distance only for now
    /* @tweakable Opacity of the main portal ring (torus) */
    ringOpacity: 0.8,
    /* @tweakable Opacity of the inner portal surface (circle) */
    innerSurfaceOpacity: 0.5,
    torusGeometry: {
        /* @tweakable Radius of the portal ring */
        radius: 15,
        /* @tweakable Thickness of the portal ring */
        tube: 2,
        /* @tweakable Number of segments around the ring radius */
        radialSegments: 16,
         /* @tweakable Number of segments around the ring tube */
        tubularSegments: 64 // Reduced default
        },
    innerGeometry: {
        /* @tweakable Radius of the inner portal surface (should be <= torus radius) */
        radius: 13,
        /* @tweakable Number of segments for the inner circle */
        segments: 32
        },
    particleConfig: {
        /* @tweakable Number of particles for portal effect */
        count: 500,
        /* @tweakable How far particles spread along the tube's thickness (factor of tube radius) */
        tubeSpreadFactor: 1.5,
        /* @tweakable How far particles spread radially from the main ring (factor of tube radius) */
        radiusSpreadFactor: 2.0,
        /* @tweakable Size of the portal particles */
        size: 0.2,
        /* @tweakable Opacity of the portal particles */
        opacity: 0.6,
        /* @tweakable Overall speed multiplier for particle animation */
        animationSpeed: 0.05,
        /* @tweakable Frequency of particle oscillation */
        oscillationFreq: 5.0,
        /* @tweakable Amplitude of particle oscillation */
        oscillationAmplitude: 0.1,
        /* @tweakable Speed of particle swirling effect */
        swirlSpeed: 0.05, // Increased default swirl
        /* @tweakable Phase difference multiplier between particle oscillations */
        phaseMultiplier: 0.5,
        /* @tweakable Amount of random color variation (0-1, 0 = none, 1 = black to full color) */
        colorVariation: 0.2
    },
    /* @tweakable Font style for portal labels */
    labelFont: 'bold 24px Arial',
    /* @tweakable Fill color style for portal labels (CSS color string) */
    labelFillStyle: null, // Default: use portal color
    /* @tweakable Width of the texture canvas for portal labels (pixels) */
    labelCanvasWidth: 512,
    /* @tweakable Height of the texture canvas for portal labels (pixels) */
    labelCanvasHeight: 64,
     /* @tweakable Width of the label plane in 3D space (null = auto-scale) */
    labelPlaneWidth: null,
     /* @tweakable Height of the label plane in 3D space (null = auto-scale) */
    labelPlaneHeight: null,
    /* @tweakable Vertical offset of the label from portal center (null = auto-place above) */
    labelYOffset: undefined, // Use undefined to distinguish from 0
    /* @tweakable List of query parameters to forward to the next URL */
    queryParamsToForward: ['username', 'color'],
    /* @tweakable Whether to forward all *other* query params not explicitly listed */
    forwardAllOtherParams: true,
    /* @tweakable Delay (ms) before activating START portal after proximity threshold is met */
    activationDelay: 3000, // Reduced default delay for start portal
    /* @tweakable Delay (ms) before redirecting via EXIT portal after activation threshold is met */
    redirectionDelay: 100, // Short delay for exit portal redirection
};

// Function to merge default values with actual data (simplified deep merge)
function mergeWithDefaults(portalData) {
    const merged = { ...portalData }; // Clone top level

    for (const key in defaultPortalData) {
        const defaultValue = defaultPortalData[key];
        const actualValue = merged[key];

        if (actualValue === undefined || actualValue === null) {
            // Value missing or explicitly null, use default
            merged[key] = (typeof defaultValue === 'function') ? defaultValue() : defaultValue;
        } else if (typeof defaultValue === 'object' && defaultValue !== null && !Array.isArray(defaultValue) && typeof actualValue === 'object' && !Array.isArray(actualValue)) {
            // Both are objects, merge nested properties (one level deep for known keys)
            if (['position', 'rotation', 'torusGeometry', 'innerGeometry', 'particleConfig'].includes(key)) {
                merged[key] = { ...defaultValue, ...actualValue };
                // No deeper merge needed for these specific structures based on defaults
            } else {
                // Keep the actual object if key doesn't match known nested structures
                merged[key] = actualValue;
            }
        }
        // Otherwise, keep the actual value (primitive, array, or object not in defaults)
    }

    // Ensure worldId is set, potentially fetching it if the function runs early
    if (!merged.worldId) {
        merged.worldId = currentWorldId; // Use cached ID or null if not ready
    }

    return merged;
}


/**
 * Fetches the list of portals for the current world. (Less used now with subscribe)
 * Returns an array of portal data objects, merged with defaults.
 * Can return an empty array while loading worldId or data.
 */
export function getPortalList() {
    if (!currentWorldId) return []; // Wait for world ID
    try {
        const portals = room.collection(PORTAL_COLLECTION_TYPE)
            .filter({ worldId: currentWorldId })
            .getList();
        // Reverse is needed because getList returns newest first
        return portals.map(mergeWithDefaults).reverse();
    } catch (error) {
        console.error("Error getting portal list:", error);
        return [];
    }
}

/**
 * Subscribes to changes in the portal list for the current world.
 * The callback function will receive the updated list of portals (merged with defaults).
 * Returns the unsubscribe function (or a Promise that resolves to it).
 */
export function subscribeToPortals(callback) {
    const performSubscription = (worldId) => {
        console.log("Subscribing to portals for world:", worldId);
        if (!worldId) {
             console.error("Cannot subscribe to portals without a valid world ID.");
             return () => { console.warn("Unsubscribe called on failed subscription."); }; // Return a no-op unsub function
        }
        try {
            const filter = room.collection(PORTAL_COLLECTION_TYPE).filter({ worldId: worldId });
            const unsubscribe = filter.subscribe((portals) => {
                // Reverse is needed because subscribe/getList returns newest first by default
                callback(portals.map(mergeWithDefaults).reverse());
            });
            // Trigger initial fetch for the callback immediately after subscribing
            callback(filter.getList().map(mergeWithDefaults).reverse());
            return unsubscribe;
        } catch (error) {
            console.error("Error subscribing to portal collection:", error);
             return () => { console.warn("Unsubscribe called on failed subscription."); }; // Return a no-op unsub function
        }
    };

    if (currentWorldId) {
        return performSubscription(currentWorldId); // World ID ready, subscribe sync
    } else {
        // World ID not ready, wait for the promise and then subscribe
        console.log("World ID not ready, waiting for info...");
        return worldInfoPromise.then(worldId => {
            return performSubscription(worldId); // Subscribe async
        }).catch(err => {
             console.error("Failed to get world ID for subscription:", err);
             return () => { console.warn("Unsubscribe called on failed subscription."); }; // Return no-op
        });
    }
}

/**
 * Creates a new portal record in the database.
 * @param {object} portalData - Initial data for the portal. Defaults will be merged.
 * @returns {Promise<object>} The created portal record.
 */
export async function createPortalRecord(portalData) {
     // Ensure world ID is available
    if (!currentWorldId) {
        await worldInfoPromise; // Wait for world ID fetch if needed
        if (!currentWorldId) throw new Error("Could not get world ID to create portal.");
    }
     // Ensure portalData includes the worldId before merging defaults
    const dataWithWorldId = { ...portalData, worldId: currentWorldId };
    const dataToCreate = mergeWithDefaults(dataWithWorldId);

    // Convert THREE vectors/eulers back to plain objects if they were passed in
    // (Should ideally happen before mergeWithDefaults if using THREE objects as input)
    if (dataToCreate.position instanceof THREE.Vector3) {
        dataToCreate.position = { x: dataToCreate.position.x, y: dataToCreate.position.y, z: dataToCreate.position.z };
    }
    if (dataToCreate.rotation instanceof THREE.Euler) {
        dataToCreate.rotation = { x: dataToCreate.rotation.x, y: dataToCreate.rotation.y, z: dataToCreate.rotation.z };
    }

    console.log("Attempting to create portal record:", dataToCreate);
    try {
        const record = await room.collection(PORTAL_COLLECTION_TYPE).create(dataToCreate);
        console.log("Portal record created successfully:", record.id);
        return record;
    } catch (error) {
        console.error("Error creating portal record:", error);
        throw error;
    }
}

// --- Helper functions (example of how you might add portals for testing) ---

export async function createDefaultStartPortal() {
    // Ensure world ID is available
    if (!currentWorldId) await worldInfoPromise;
    if (!currentWorldId) {
         console.error("Cannot create start portal without world ID.");
         return null;
    }

    // Check if a start portal already exists for this world
    const existingPortals = getPortalList(); // Use synchronous getList here for a quick check
    const hasStartPortal = existingPortals.some(p => p.worldId === currentWorldId && !p.targetUrlBase);

    if (!hasStartPortal) {
        console.log("No start portal found for this world, creating default one...");
        const startData = {
            // Explicitly set properties for a start portal, overriding defaults if needed
            position: { x: 0, y: defaultPortalData.position.y, z: 0 }, // Position at origin
            rotation: { x: 0, y: 0, z: 0 },
            color: 0xff0000, // Red
            label: "START",
            targetUrlBase: null, // Explicitly null for start portal
            refUrl: 'portal--api.on.websim.ai', // Example reference URL (where you came from)
            worldId: currentWorldId // Ensure it has the correct world ID
        };
        return createPortalRecord(startData); // Let createPortalRecord handle merging other defaults
    } else {
        console.log("Start portal already exists for this world.");
        return null; // Don't create duplicates
    }
}

export async function createDefaultExitPortal(target = 'https://portal.pieter.com', label = 'EXIT', position = { x: 0, y: 10, z: -200 }) {
     // Ensure world ID is available
    if (!currentWorldId) await worldInfoPromise;
     if (!currentWorldId) {
        console.error("Cannot create exit portal without world ID.");
        return null;
    }

     // Check if an exit portal with the same targetUrlBase already exists
     const existingPortals = getPortalList();
     const hasExitPortal = existingPortals.some(p => p.worldId === currentWorldId && p.targetUrlBase === target);

     if (!hasExitPortal) {
        console.log(`No exit portal found for target ${target}, creating default one...`);
         const exitData = {
            position: position,
            rotation: { x: 0, y: 0, z: 0 },
            color: 0x00ff00, // Green
            label: label,
            targetUrlBase: target, // Makes it an exit portal
            refUrl: null, // Exit portals don't need refUrl
            worldId: currentWorldId // Ensure it has the correct world ID
        };
         return createPortalRecord(exitData);
     } else {
         console.log(`Exit portal for target ${target} already exists.`);
         return null;
     }
}

// Optional: Add functions to easily add/manage portals via console for debugging
window.debugCreatePortal = createPortalRecord;
window.debugCreateDefaultStart = createDefaultStartPortal;
window.debugCreateDefaultExit = createDefaultExitPortal;
// Add a way to clear portals for the current world (use with caution!)
window.debugClearMyPortals = async () => {
    if (!currentWorldId) await worldInfoPromise;
    if (!currentWorldId) { console.error("No world ID"); return; }
    console.warn(`Attempting to delete all portals for world ${currentWorldId}...`);
    const myUsername = room.self?.profile.username; // Assuming WebsimSocket exposes self profile
    if (!myUsername) { console.error("Could not get own username."); return; }

    const portals = room.collection(PORTAL_COLLECTION_TYPE)
        .filter({ worldId: currentWorldId })
        .getList();

    let deletedCount = 0;
    for (const portal of portals) {
        // IMPORTANT: Check ownership before deleting if permissions allow
        if (portal.username === myUsername) {
            try {
                await room.collection(PORTAL_COLLECTION_TYPE).delete(portal.id);
                console.log(`Deleted portal ${portal.id}`);
                deletedCount++;
            } catch (error) {
                console.error(`Failed to delete portal ${portal.id}:`, error);
            }
        } else {
             console.log(`Skipping portal ${portal.id} (not owned by ${myUsername})`);
        }
    }
    console.log(`Deletion attempt complete. Deleted ${deletedCount} portals owned by you.`);
};

console.log("Portal Manager initialized. Use debug functions in console (e.g., debugCreateDefaultStart(), debugClearMyPortals()).");
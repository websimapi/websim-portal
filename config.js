import * as THREE from 'three';

// --- Constants ---
/* @tweakable Default X spawn coordinate if no entry portal specified */
export const SPAWN_POINT_X = 0;
/* @tweakable Default Y spawn coordinate if no entry portal specified */
export const SPAWN_POINT_Y = 10;
/* @tweakable Default Z spawn coordinate if no entry portal specified */
export const SPAWN_POINT_Z = 60; // Default spawn further away if no portal
/* @tweakable Offset in front of an entry portal where the player spawns (local Z) */
export const SPAWN_OFFSET_Z = 25; // Distance in front of portal center

/* @tweakable Default Portal Geometry Configuration */
export const defaultPortalGeometry = {
  /* @tweakable Default radius of the portal ring */
  radius: 15,
  /* @tweakable Default thickness of the portal ring tube */
  tube: 2,
  /* @tweakable Default radial segments for the portal ring */
  radialSegments: 16,
  /* @tweakable Default tubular segments for the portal ring */
  tubularSegments: 100,
  /* @tweakable Default radius of the portal inner surface */
  innerRadius: 13, // Should be radius - tube radius
  /* @tweakable Default segments for the portal inner surface */
  innerSegments: 32,
};

/* @tweakable Default Portal Material Configuration */
export const defaultPortalMaterial = {
  /* @tweakable Default emissive color factor (multiplied by base color) */
  emissiveFactor: 1.0,
  /* @tweakable Default opacity for the portal ring */
  torusOpacity: 0.8,
  /* @tweakable Default opacity for the portal inner surface */
  innerOpacity: 0.5,
};

/* @tweakable Default Portal Particle Configuration */
export const defaultParticleConfig = {
   /* @tweakable Default number of particles per portal */
  count: 1000,
  /* @tweakable Spread factor along the tube's cross-section (relative to tube radius) */
  tubeSpreadFactor: 1.5,
   /* @tweakable Spread factor radially outwards from the main ring (absolute units) */
  radiusSpreadFactor: 1.0, // Spread radially from the main torus ring
  /* @tweakable Default particle size */
  size: 0.2,
  /* @tweakable Default particle opacity */
  opacity: 0.6,
  /* @tweakable Default base color variation factor (0-1) */
  colorVariation: 0.2,
  /* @tweakable Default animation speed multiplier */
  animationSpeed: 0.05,
  /* @tweakable Default oscillation frequency (currently unused in animation) */
  oscillationFreq: 5.0,
  /* @tweakable Default oscillation amplitude (currently unused in animation) */
  oscillationAmplitude: 0.1,
  /* @tweakable Default swirl speed around the portal's local Z axis */
  swirlSpeed: 0.001, // Keep low for subtle effect
  /* @tweakable Default phase multiplier for oscillation variation (currently unused) */
  phaseMultiplier: 0.5,
};

/* @tweakable Default Portal Label Configuration */
export const defaultLabelConfig = {
    /* @tweakable Default CSS font string for portal labels */
    font: 'bold 32px Arial',
    /* @tweakable Default text color override (if null, uses portal color) */
    fillStyle: null, // e.g., '#FFFFFF' or null to use portal color
    /* @tweakable Default width of the texture canvas for labels */
    canvasWidth: 512,
    /* @tweakable Default height of the texture canvas for labels */
    canvasHeight: 64,
    /* @tweakable Default width of the label plane in 3D space */
    planeWidth: 30,
    /* @tweakable Default height of the label plane in 3D space */
    planeHeight: 4, // Adjusted height based on canvas ratio
    /* @tweakable Default vertical offset of the label from the portal center */
    yOffset: 20, // Distance above portal center
};

/* @tweakable Default Portal Interaction Configuration */
export const defaultPortalInteraction = {
    /* @tweakable Distance from center for player to be considered 'near' (triggers preload/timers) */
    activationDistance: 50,
    /* @tweakable If true, player must intersect the portal's bounding box to redirect. If false, distance check is enough. */
    collisionActivation: true,
    /* @tweakable List of query parameters to automatically forward to the target URL */
    queryParamsToForward: ['username', 'color', 'ref'], // Added 'ref' just in case
    /* @tweakable Forward all other query parameters not explicitly listed */
    forwardAllOtherParams: true,
    /* @tweakable Delay in milliseconds before redirection occurs after activation (0 for immediate) */
    redirectionDelay: 50, // Small delay allows logs to flush
    /* @tweakable Delay in milliseconds after entering range before 'entry' portal redirects back using refUrl */
    entryActivationDelay: 5000, // 5 seconds
};

/* @tweakable Player (Plane) Configuration */
export const playerConfig = {
    /* @tweakable Dimensions of the player plane (base width, tip-to-tail length) */
    size: { width: 5, length: 8 },
    /* @tweakable Default base color of the player object (can be overridden by URL param 'color') */
    color: 0x0099ff, // Light blue default
    /* @tweakable Rate of turning (yaw) in radians per second */
    turnSpeed: 1.5,
    /* @tweakable Acceleration when thrusting forward (units per second^2) */
    forwardAcceleration: 50.0,
     /* @tweakable Deceleration/Braking force (units per second^2) */
    brakingDeceleration: 60.0,
    /* @tweakable Maximum forward speed (units per second) */
    maxSpeed: 100.0,
    /* @tweakable Vertical speed (units per second) */
    verticalSpeed: 20.0,
    /* @tweakable Damping factor for velocity (0-1, higher = more damping/drag) */
    dampingFactor: 0.05, // Low value means less damping (glides more)
     /* @tweakable Minimum Y altitude the plane can reach */
    minAltitude: 2.0,
};

/* @tweakable Scene background color */
export const sceneBackgroundColor = 0x1a1a2a; // Darker blue/purple
/* @tweakable Fog color (should ideally match background or blend well) */
export const fogColor = 0x1a1a2a;
/* @tweakable Fog density (higher value = fades quicker) */
export const fogDensity = 0.006;
/* @tweakable Ambient light color */
export const ambientLightColor = 0x606080; // More ambient light
/* @tweakable Ambient light intensity */
export const ambientLightIntensity = 1.0; // Increased intensity
/* @tweakable Directional light color */
export const directionalLightColor = 0xffffff;
/* @tweakable Directional light intensity */
export const directionalLightIntensity = 0.8; // Slightly less intense directional
/* @tweakable Directional light position */
export const directionalLightPosition = new THREE.Vector3(50, 100, 75);
/* @tweakable Ground plane color */
export const groundColor = 0x333343; // Matching dark ground
/* @tweakable Ground plane size (needs to be large enough for view distance) */
export const groundSize = 5000;
/* @tweakable Camera initial vertical offset from player */
export const cameraVerticalOffset = 15;
/* @tweakable Camera initial distance behind player */
export const cameraDistanceOffset = 30;
/* @tweakable Camera Field of View (FOV) */
export const cameraFov = 75;
/* @tweakable Camera Near clipping plane */
export const cameraNear = 0.1;
/* @tweakable Camera Far clipping plane (adjust based on fog) */
export const cameraFar = 1000; // Reduced based on fog density
/* @tweakable Controls damping factor for smoother camera movement */
export const controlsDampingFactor = 0.05;
/* @tweakable How quickly the camera follows the player (0-1, higher is faster) */
export const cameraFollowLerpFactor = 0.1;

/* @tweakable Default 'Exit' Portal Data (used if DB is empty) */
export const defaultExitPortalData = {
    // Make sure position is an object {x, y, z}
    position: { x: 0, y: 25, z: -200 }, // Raised Y position
    // Rotation in degrees {x, y, z}
    rotation: { x: 0, y: 0, z: 0 },
    color: 0x00ffaa, // Cyan/Green exit color
    label: { text: 'EXIT PORTAL' },
    targetUrl: 'https://portal.pieter.com', // Default exit destination
    refUrl: null, // Exit portals typically don't have a refUrl
    // interaction settings will use defaults from defaultPortalInteraction
};

/* @tweakable Default 'Entry' Portal Data (used if DB is empty) */
export const defaultEntryPortalData = {
    // Use spawn constants for default position
    position: { x: SPAWN_POINT_X, y: SPAWN_POINT_Y, z: SPAWN_POINT_Z },
    // Rotation in degrees {x, y, z}
    rotation: { x: 0, y: 0, z: 0 },
    color: 0xffaa00, // Orange entry color
    label: { text: 'ENTRY PORTAL' },
    targetUrl: null, // No target means it's an entry point
    refUrl: 'portal--api.on.websim.ai', // Default reference back URL
    // interaction settings will use defaults from defaultPortalInteraction
};
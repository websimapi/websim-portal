import * as THREE from 'three';

// --- Constants ---
/* @tweakable Default X spawn coordinate if no entry portal specified */
export const SPAWN_POINT_X = 0;
/* @tweakable Default Y spawn coordinate if no entry portal specified */
export const SPAWN_POINT_Y = 10;
/* @tweakable Default Z spawn coordinate if no entry portal specified */
export const SPAWN_POINT_Z = 60; // Default spawn further away if no portal
/* @tweakable Offset in front of an entry portal where the player spawns */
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
  innerRadius: 13,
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
  /* @tweakable Default spread factor along the tube's axis */
  tubeSpreadFactor: 1.5,
   /* @tweakable Default spread factor radially from the main ring */
  radiusSpreadFactor: 2.0,
  /* @tweakable Default particle size */
  size: 0.2,
  /* @tweakable Default particle opacity */
  opacity: 0.6,
  /* @tweakable Default base color variation factor (0-1) */
  colorVariation: 0.2,
  /* @tweakable Default animation speed multiplier */
  animationSpeed: 0.05,
  /* @tweakable Default oscillation frequency */
  oscillationFreq: 5.0,
  /* @tweakable Default oscillation amplitude */
  oscillationAmplitude: 0.1,
  /* @tweakable Default swirl speed around the Z axis */
  swirlSpeed: 0.001,
  /* @tweakable Default phase multiplier for oscillation variation */
  phaseMultiplier: 0.5,
};

/* @tweakable Default Portal Label Configuration */
export const defaultLabelConfig = {
    /* @tweakable Default CSS font string for portal labels */
    font: 'bold 32px Arial',
    /* @tweakable Default width of the texture canvas for labels */
    canvasWidth: 512,
    /* @tweakable Default height of the texture canvas for labels */
    canvasHeight: 64,
    /* @tweakable Default width of the label plane in 3D space */
    planeWidth: 30,
    /* @tweakable Default height of the label plane in 3D space */
    planeHeight: 5,
    /* @tweakable Default vertical offset of the label from the portal center */
    yOffset: 20,
};

/* @tweakable Default Portal Interaction Configuration */
export const defaultPortalInteraction = {
    /* @tweakable Default distance from center for player to be considered 'near' */
    activationDistance: 50,
    /* @tweakable Default: If true, player must intersect the portal's bounding box to redirect. If false, distance check is enough. */
    collisionActivation: true,
    /* @tweakable Default list of query parameters to automatically forward to the target URL */
    queryParamsToForward: ['username', 'color'],
    /* @tweakable Default: Forward all other query parameters not explicitly listed */
    forwardAllOtherParams: true,
    /* @tweakable Default delay in milliseconds before redirection occurs (0 for immediate) */
    redirectionDelay: 0,
    /* @tweakable Default delay in milliseconds before 'entry' portal redirects back using refUrl */
    entryActivationDelay: 5000,
};

/* @tweakable Player (Plane) Configuration */
export const playerConfig = {
    /* @tweakable Dimensions of the player plane (width, length) */
    size: { width: 5, length: 8 },
    /* @tweakable Color of the player object */
    color: 0x0000ff, // Default blue, can be overridden by URL param 'color'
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
export const sceneBackgroundColor = 0x87CEEB; // Sky blue
/* @tweakable Fog color (should match background) */
export const fogColor = 0x87CEEB;
/* @tweakable Fog density (higher value = fades quicker) */
export const fogDensity = 0.005;
/* @tweakable Ambient light color */
export const ambientLightColor = 0xaaaaaa; // Slightly less intense ambient
/* @tweakable Ambient light intensity */
export const ambientLightIntensity = 0.8;
/* @tweakable Directional light color */
export const directionalLightColor = 0xffffff;
/* @tweakable Directional light intensity */
export const directionalLightIntensity = 1.0;
/* @tweakable Directional light position */
export const directionalLightPosition = new THREE.Vector3(50, 100, 75);
/* @tweakable Ground plane color */
export const groundColor = 0x556B2F; // Dark Olive Green
/* @tweakable Ground plane size (needs to be large enough for view distance) */
export const groundSize = 5000; // Larger ground plane for infinite effect
/* @tweakable Camera initial vertical offset from player */
export const cameraVerticalOffset = 15; // Closer vertically
/* @tweakable Camera initial distance behind player */
export const cameraDistanceOffset = 30; // Closer horizontally
/* @tweakable Camera Field of View (FOV) */
export const cameraFov = 75;
/* @tweakable Camera Near clipping plane */
export const cameraNear = 0.1;
/* @tweakable Camera Far clipping plane (adjust based on fog) */
export const cameraFar = 1500; // Can be reduced due to fog
/* @tweakable Controls damping factor for smoother camera movement */
export const controlsDampingFactor = 0.05;
/* @tweakable How quickly the camera follows the player (0-1, higher is faster) */
export const cameraFollowLerpFactor = 0.1;

/* @tweakable Default 'Exit' Portal Data (used if DB is empty) */
export const defaultExitPortalData = {
    position: { x: 0, y: 10, z: -200 },
    rotation: { x: 0, y: 0, z: 0 },
    color: 0x00ff00, // Green
    label: { text: 'EXIT PORTAL' },
    targetUrl: 'https://portal.pieter.com', // Default exit destination
    refUrl: null,
    // interaction settings will use defaults from defaultPortalInteraction
};

/* @tweakable Default 'Entry' Portal Data (used if DB is empty) */
export const defaultEntryPortalData = {
    position: { x: SPAWN_POINT_X, y: SPAWN_POINT_Y, z: SPAWN_POINT_Z }, // Use spawn constants
    rotation: { x: 0, y: 0, z: 0 },
    color: 0xff0000, // Red
    label: { text: 'ENTRY PORTAL' },
    targetUrl: null, // No target means it's an entry point
    refUrl: 'portal--api.on.websim.ai', // Default reference back URL
    // interaction settings will use defaults from defaultPortalInteraction
};
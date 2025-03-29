import * as THREE from 'three';

// --- Constants ---
/* @tweakable Default X spawn coordinate if start portal is active */
export const SPAWN_POINT_X = 0;
/* @tweakable Default Y spawn coordinate if start portal is active */
export const SPAWN_POINT_Y = 50; // Adjusted Y to avoid ground collision if ground is at 0
/* @tweakable Default Z spawn coordinate if start portal is active. Player will spawn slightly in front of this. */
export const SPAWN_POINT_Z = 0;
/* @tweakable Offset in front of the start portal where the player spawns */
export const SPAWN_OFFSET_Z = 25; // Distance in front of portal center

/* @tweakable Start Portal Configuration */
export const startPortalConfig = {
  /* @tweakable Initial position of the start portal */
  position: new THREE.Vector3(SPAWN_POINT_X, SPAWN_POINT_Y, SPAWN_POINT_Z), // Use constants defined above
  /* @tweakable Initial rotation of the start portal (Euler angles in radians) */
  rotation: new THREE.Euler(0, 0, 0), // Face towards positive Z initially
  /* @tweakable Geometry of the portal ring {radius, tube, radialSegments, tubularSegments} */
  torusGeometry: { radius: 15, tube: 2, radialSegments: 16, tubularSegments: 100 },
  /* @tweakable Material of the portal ring {color, emissive, transparent, opacity} */
  torusMaterial: { color: 0xff0000, emissive: 0xff0000, transparent: true, opacity: 0.8 },
  /* @tweakable Geometry of the portal inner surface {radius, segments} */
  innerGeometry: { radius: 13, segments: 32 },
   /* @tweakable Material of the portal inner surface {color, transparent, opacity, side} */
  innerMaterial: { color: 0xff0000, transparent: true, opacity: 0.5, side: THREE.DoubleSide },
  /* @tweakable Number of particles */
  particleCount: 1000,
   /* @tweakable How far particles spread out along the tube's axis */
  particleTubeSpreadFactor: 1.5,
  /* @tweakable How far particles spread out radially from the main ring */
  particleRadiusSpreadFactor: 2.0,
  /* @tweakable Material of the particles {size, vertexColors, transparent, opacity} */
  particleMaterial: { size: 0.2, vertexColors: true, transparent: true, opacity: 0.6 },
  /* @tweakable Base color of the particles */
  particleColor: new THREE.Color(0xff0000),
  /* @tweakable Speed multiplier for particle animation */
  particleAnimationSpeed: 0.05, // General speed control (used below)
  /* @tweakable Frequency of particle oscillation */
  particleOscillationFreq: 5.0,
  /* @tweakable Amplitude (intensity) of particle oscillation */
  particleOscillationAmplitude: 0.1,
  /* @tweakable Speed of particle swirling around the Z axis */
  particleSwirlSpeed: 0.001,
  /* @tweakable Phase multiplier for particle oscillation variation */
  particlePhaseMultiplier: 0.5,
  /* @tweakable Color variation factor (0-1) for particles */
  particleColorVariation: 0.2,
   /* @tweakable Distance from center for player to be considered 'near' */
  activationDistance: 50,
   /* @tweakable Delay in milliseconds before redirection after entering activation distance */
  activationDelay: 5000, // milliseconds
  /* @tweakable Whether the start portal is enabled (controlled by 'portal' URL parameter) */
  enabled: false, // Default to false, set in main.js based on URL param
};

/* @tweakable Exit Portal Configuration */
export const exitPortalConfig = {
  /* @tweakable Initial position of the exit portal */
  position: new THREE.Vector3(0, 50, -150), // Moved closer and lower for visibility
  /* @tweakable Initial rotation of the exit portal (Euler angles in radians) */
  rotation: new THREE.Euler(0, 0, 0), // Face towards positive Z
  /* @tweakable Geometry of the portal ring {radius, tube, radialSegments, tubularSegments} */
  torusGeometry: { radius: 15, tube: 2, radialSegments: 16, tubularSegments: 100 },
  /* @tweakable Material of the portal ring {color, emissive, transparent, opacity} */
  torusMaterial: { color: 0x00ff00, emissive: 0x00ff00, transparent: true, opacity: 0.8 },
  /* @tweakable Geometry of the portal inner surface {radius, segments} */
  innerGeometry: { radius: 13, segments: 32 },
  /* @tweakable Material of the portal inner surface {color, transparent, opacity, side} */
  innerMaterial: { color: 0x00ff00, transparent: true, opacity: 0.5, side: THREE.DoubleSide },
  /* @tweakable Configuration for the portal label */
  label: {
    /* @tweakable Text displayed above the portal */
    text: 'VIBEVERSE PORTAL',
    /* @tweakable CSS font string for the label */
    font: 'bold 32px Arial',
    /* @tweakable Color of the label text */
    fillStyle: '#00ff00',
    /* @tweakable Width of the texture canvas for the label */
    canvasWidth: 512,
    /* @tweakable Height of the texture canvas for the label */
    canvasHeight: 64,
    /* @tweakable Width of the label plane in 3D space */
    planeWidth: 30,
     /* @tweakable Height of the label plane in 3D space */
    planeHeight: 5,
    /* @tweakable Vertical offset of the label from the portal center */
    yOffset: 20,
  },
  /* @tweakable Number of particles */
  particleCount: 1000,
  /* @tweakable How far particles spread out along the tube's axis */
  particleTubeSpreadFactor: 1.5,
  /* @tweakable How far particles spread out radially from the main ring */
  particleRadiusSpreadFactor: 2.0,
  /* @tweakable Material of the particles {size, vertexColors, transparent, opacity} */
  particleMaterial: { size: 0.2, vertexColors: true, transparent: true, opacity: 0.6 },
  /* @tweakable Base color of the particles */
  particleColor: new THREE.Color(0x00ff00),
  /* @tweakable Speed multiplier for particle animation */
  particleAnimationSpeed: 0.05, // General speed control (used below)
  /* @tweakable Frequency of particle oscillation */
  particleOscillationFreq: 5.0,
  /* @tweakable Amplitude (intensity) of particle oscillation */
  particleOscillationAmplitude: 0.1,
  /* @tweakable Speed of particle swirling around the Z axis */
  particleSwirlSpeed: 0.001,
  /* @tweakable Phase multiplier for particle oscillation variation */
  particlePhaseMultiplier: 0.5,
   /* @tweakable Color variation factor (0-1) for particles */
  particleColorVariation: 0.2,
  /* @tweakable Distance from center for player to be considered 'near' */
  activationDistance: 50,
  /* @tweakable If true, player must intersect the portal's bounding box to redirect. If false, distance check is enough. */
  collisionActivation: true,
   /* @tweakable Base URL to redirect to when entering the exit portal */
  targetUrlBase: 'https://portal.pieter.com', // Example URL
  /* @tweakable List of query parameters to automatically forward to the target URL */
  queryParamsToForward: ['username', 'color'], // Removed 'speed' as it's now related to movement
  /* @tweakable Forward all other query parameters not explicitly listed */
  forwardAllOtherParams: true,
  /* @tweakable Delay in milliseconds before redirection occurs (0 for immediate) */
  redirectionDelay: 0,
};

/* @tweakable Player Configuration */
export const playerConfig = {
    /* @tweakable Dimensions of the player object */
    size: { width: 5, height: 15, depth: 5 },
    /* @tweakable Initial position of the player (if not spawning via start portal) */
    initialPosition: new THREE.Vector3(10, 7.5, 60), // Y position is set relative to ground in main.js
    /* @tweakable Color of the player object */
    color: 0x0000ff,
    /* @tweakable Player horizontal movement speed (units per second) */
    horizontalSpeed: 25.0,
    /* @tweakable Player vertical thrust power when holding fly buttons (units/s^2) */
    verticalThrust: 60.0,
    /* @tweakable Downward acceleration when falling (units/s^2) */
    gravity: 35.0,
    /* @tweakable Maximum vertical speed when falling (units/s) */
    maxFallSpeed: 40.0,
    /* @tweakable Maximum vertical speed when flying up (units/s) */
    maxFlySpeed: 30.0,
    /* @tweakable Enable player bobbing animation */
    enableBobbing: true,
    /* @tweakable Speed of the player bobbing animation */
    bobbingSpeed: 2,
    /* @tweakable Amplitude of the player bobbing animation */
    bobbingAmplitude: 0.5,
};

/* @tweakable Scene background color */
export const sceneBackgroundColor = 0x111111;
/* @tweakable Ambient light color */
export const ambientLightColor = 0xffffff;
/* @tweakable Ambient light intensity */
export const ambientLightIntensity = 0.6;
/* @tweakable Directional light color */
export const directionalLightColor = 0xffffff;
/* @tweakable Directional light intensity */
export const directionalLightIntensity = 1.0;
/* @tweakable Directional light position */
export const directionalLightPosition = new THREE.Vector3(50, 100, 75);
/* @tweakable Ground plane color */
export const groundColor = 0x333333;
/* @tweakable Ground plane size */
export const groundSize = 1000;
/* @tweakable Camera initial vertical offset from player */
export const cameraVerticalOffset = 30;
/* @tweakable Camera initial distance behind player */
export const cameraDistanceOffset = 50;
/* @tweakable Camera Field of View (FOV) */
export const cameraFov = 75;
/* @tweakable Camera Near clipping plane */
export const cameraNear = 0.1;
/* @tweakable Camera Far clipping plane */
export const cameraFar = 2000;
/* @tweakable Controls damping factor for smoother camera movement */
export const controlsDampingFactor = 0.05;
/* @tweakable How quickly the camera target snaps to the player position (0=instant, 1=never) - lower is faster */
export const cameraTargetLag = 0.1;
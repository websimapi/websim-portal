import * as THREE from 'three';

/* @tweakable Start Portal Configuration */
export const startPortalConfig = {
  position: new THREE.Vector3(0, 50, 0), // Initial position of the start portal
  rotation: new THREE.Euler(0.35, 0, 0), // Initial rotation of the start portal
  torusGeometry: { radius: 15, tube: 2, radialSegments: 16, tubularSegments: 100 }, // Geometry of the portal ring
  torusMaterial: { color: 0xff0000, emissive: 0xff0000, transparent: true, opacity: 0.8 }, // Material of the portal ring
  innerGeometry: { radius: 13, segments: 32 }, // Geometry of the portal inner surface
  innerMaterial: { color: 0xff0000, transparent: true, opacity: 0.5, side: THREE.DoubleSide }, // Material of the portal inner surface
  particleCount: 1000, // Number of particles
  particleMaterial: { size: 0.2, vertexColors: true, transparent: true, opacity: 0.6 }, // Material of the particles
  particleColor: new THREE.Color(0xff0000), // Base color of the particles
  particleAnimationSpeed: 0.05, // Speed of particle animation
  activationDistance: 50, // Distance at which the portal activates
  activationDelay: 5000, // Delay before checking portal activation (ms)
  enabled: true, // Whether the start portal is enabled (based on URL param 'portal')
};

/* @tweakable Exit Portal Configuration */
export const exitPortalConfig = {
  position: new THREE.Vector3(-200, 200, -300), // Initial position of the exit portal
  rotation: new THREE.Euler(0.35, 0, 0), // Initial rotation of the exit portal
  torusGeometry: { radius: 15, tube: 2, radialSegments: 16, tubularSegments: 100 }, // Geometry of the portal ring
  torusMaterial: { color: 0x00ff00, emissive: 0x00ff00, transparent: true, opacity: 0.8 }, // Material of the portal ring
  innerGeometry: { radius: 13, segments: 32 }, // Geometry of the portal inner surface
  innerMaterial: { color: 0x00ff00, transparent: true, opacity: 0.5, side: THREE.DoubleSide }, // Material of the portal inner surface
  label: {
    text: 'VIBEVERSE PORTAL', // Text displayed above the portal
    font: 'bold 32px Arial', // Font style for the label
    fillStyle: '#00ff00', // Color of the label text
    canvasWidth: 512, // Width of the texture canvas
    canvasHeight: 64, // Height of the texture canvas
    planeWidth: 30, // Width of the label plane
    planeHeight: 5, // Height of the label plane
    yOffset: 20, // Vertical offset of the label from the portal center
  },
  particleCount: 1000, // Number of particles
  particleMaterial: { size: 0.2, vertexColors: true, transparent: true, opacity: 0.6 }, // Material of the particles
  particleColor: new THREE.Color(0x00ff00), // Base color of the particles
  particleAnimationSpeed: 0.05, // Speed of particle animation
  activationDistance: 50, // Distance at which the portal activates
  collisionActivation: true, // Whether direct collision is required for activation
  targetUrlBase: 'https://portal.pieter.com', // Base URL to redirect to
  queryParamsToForward: ['username', 'color', 'speed'], // Query parameters to forward
};

/* @tweakable Player Configuration (Example) */
export const playerConfig = {
    size: { width: 10, height: 20, depth: 10 },
    initialPosition: new THREE.Vector3(0, 10, 50),
    color: 0x0000ff,
    speed: 5,
};

// Constants (Can be moved to config if tweakable)
export const SPAWN_POINT_X = 0;
export const SPAWN_POINT_Y = 50;
export const SPAWN_POINT_Z = 0;

// URL parameter check
const urlParams = new URLSearchParams(window.location.search);
startPortalConfig.enabled = urlParams.has('portal');

import * as THREE from 'three';

/* @tweakable Start Portal Configuration */
export const startPortalConfig = {
  /* @tweakable Initial position of the start portal */
  position: new THREE.Vector3(SPAWN_POINT_X, SPAWN_POINT_Y, SPAWN_POINT_Z), // Use constants defined below
  /* @tweakable Initial rotation of the start portal */
  rotation: new THREE.Euler(0.35, 0, 0),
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
  /* @tweakable Material of the particles {size, vertexColors, transparent, opacity} */
  particleMaterial: { size: 0.2, vertexColors: true, transparent: true, opacity: 0.6 },
  /* @tweakable Base color of the particles */
  particleColor: new THREE.Color(0xff0000),
  /* @tweakable Speed multiplier for particle animation */
  particleAnimationSpeed: 0.05,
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
  position: new THREE.Vector3(-200, 200, -300),
  /* @tweakable Initial rotation of the exit portal */
  rotation: new THREE.Euler(0.35, 0, 0),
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
  /* @tweakable Material of the particles {size, vertexColors, transparent, opacity} */
  particleMaterial: { size: 0.2, vertexColors: true, transparent: true, opacity: 0.6 },
  /* @tweakable Base color of the particles */
  particleColor: new THREE.Color(0x00ff00),
  /* @tweakable Speed multiplier for particle animation */
  particleAnimationSpeed: 0.05,
  /* @tweakable Distance from center for player to be considered 'near' */
  activationDistance: 50,
  /* @tweakable If true, player must intersect the portal's bounding box to redirect. If false, distance check is enough. */
  collisionActivation: true,
   /* @tweakable Base URL to redirect to when entering the exit portal */
  targetUrlBase: 'https://portal.pieter.com', // Example URL
  /* @tweakable List of query parameters to automatically forward to the target URL */
  queryParamsToForward: ['username', 'color', 'speed'], // Add any other params needed
};

/* @tweakable Player Configuration (Example - replace with your actual player setup) */
export const playerConfig = {
    /* @tweakable Dimensions of the player object */
    size: { width: 5, height: 15, depth: 5 },
    /* @tweakable Initial position of the player */
    initialPosition: new THREE.Vector3(10, 7.5, 60),
    /* @tweakable Color of the player object */
    color: 0x0000ff,
    /* @tweakable Player speed (used for forwarding parameter) */
    speed: 5, // Example value
};

// --- Constants ---
/* @tweakable Default X spawn coordinate if start portal is active */
export const SPAWN_POINT_X = 0;
/* @tweakable Default Y spawn coordinate if start portal is active */
export const SPAWN_POINT_Y = 50; // Adjusted Y to avoid ground collision
/* @tweakable Default Z spawn coordinate if start portal is active */
export const SPAWN_POINT_Z = 0;


import * as THREE from 'three';

// --- Constants ---
/* @tweakable Default X spawn coordinate if start portal is NOT active */
export const DEFAULT_SPAWN_X = 0;
/* @tweakable Default Y spawn coordinate if start portal is NOT active */
export const DEFAULT_SPAWN_Y = 10;
/* @tweakable Default Z spawn coordinate if start portal is NOT active */
export const DEFAULT_SPAWN_Z = 50; // Start further away if no portal
/* @tweakable Offset in front of the start portal where the player spawns */
export const SPAWN_OFFSET_Z = 25; // Distance in front of portal center
/* @tweakable Offset vertically when spawning relative to start portal */
export const SPAWN_OFFSET_Y = 2; // Spawn slightly above portal center Y

/* @tweakable Player (Plane) Configuration */
export const playerConfig = {
    /* @tweakable Dimensions of the player plane (width, length) */
    size: { width: 5, length: 8 },
    /* @tweakable Initial position of the player (if not spawning via start portal) */
    initialPosition: new THREE.Vector3(DEFAULT_SPAWN_X, DEFAULT_SPAWN_Y, DEFAULT_SPAWN_Z), // Use default constants
    /* @tweakable Color of the player object */
    color: 0x0000ff, // Blue default
    /* @tweakable Shininess of the player material (Phong) */
    shininess: 30,
    /* @tweakable Specular color of the player material */
    specularColor: 0x111111,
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
    /* @tweakable Damping factor for velocity (0-1, higher = more damping/drag, applied per second) */
    dampingFactor: 0.05, // e.g., 0.05 means speed reduces to 95% per second when not accelerating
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
/* @tweakable Controls damping factor for smoother camera movement (OrbitControls) */
export const controlsDampingFactor = 0.05;
/* @tweakable How quickly the camera follows the player (0-1, higher is faster lerp) */
export const cameraFollowLerpFactor = 0.1;
/* @tweakable Maximum vertical angle for OrbitControls (radians) */
export const controlsMaxPolarAngle = Math.PI * 0.55; // Prevent looking straight down or flipping under
/* @tweakable Minimum vertical angle for OrbitControls (radians) */
export const controlsMinPolarAngle = Math.PI * 0.1; // Prevent looking straight up too much
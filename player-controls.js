import * as THREE from 'three';

const keyboardState = {};
let playerMesh;
let playerConfigRef; // Store reference to config for access in update loop
let currentForwardSpeed = 0;
const velocity = new THREE.Vector3(); // Keep track of player velocity for smoother movement/damping
const dampingFactor = new THREE.Vector3(1, 1, 1); // Damping applied per frame

// --- Initialization ---

export function initPlayer(scene, config, initialPosition) {
    playerConfigRef = config; // Store config

    // Use a simple triangular shape for the plane
    const planeShape = new THREE.Shape();
    /* @tweakable Player plane width (base of triangle) */
    const planeWidth = config.size.width;
    /* @tweakable Player plane length (height of triangle) */
    const planeLength = config.size.length;
    planeShape.moveTo(0, -planeLength / 2);
    planeShape.lineTo(-planeWidth / 2, planeLength / 2);
    planeShape.lineTo(planeWidth / 2, planeLength / 2);
    planeShape.lineTo(0, -planeLength / 2); // Close the shape

    const playerGeometry = new THREE.ShapeGeometry(planeShape);
    // Rotate geometry so the shape points down -Z locally (forward) when Mesh rotation is 0,0,0
    playerGeometry.rotateX(Math.PI / 2);

    /* @tweakable Player mesh material color */
    const playerMaterial = new THREE.MeshPhongMaterial({
        color: config.color,
        side: THREE.DoubleSide,
        /* @tweakable Shininess of the player material */
        shininess: config.shininess,
        /* @tweakable Specular color of the player material */
        specular: config.specularColor,
     });
    playerMesh = new THREE.Mesh(playerGeometry, playerMaterial);
    playerMesh.position.copy(initialPosition);
    // Initial rotation might depend on whether spawning at default or portal
    // We'll set it explicitly in main.js after determining spawn point
    // playerMesh.rotation.y = Math.PI; // Point the plane forward initially (along negative Z)
    scene.add(playerMesh);

    // Initialize Keyboard Listeners
    window.addEventListener('keydown', (event) => {
        keyboardState[event.code] = true;
    });
    window.addEventListener('keyup', (event) => {
        keyboardState[event.code] = false;
    });

    // Calculate damping factor based on config (applied per second, needs adjustment for delta)
    // We will apply damping = (1 - dampingFactor) ^ delta
    // Storing the base factor for clarity might be better:
    /* @tweakable Damping factor for velocity (0-1, lower is less damping, more glide) */
    playerConfigRef.dampingBase = 1.0 - config.dampingFactor; // e.g., 0.95 means 5% reduction per second


    return {
        player: playerMesh,
        updatePlayerMovement: updatePlayerMovement // Expose the update function
    };
}

// --- Update Loop ---

function updatePlayerMovement(delta, elapsedTime, camera) {
    if (!playerMesh || !playerConfigRef) return;

    /* @tweakable Rate of turning (yaw) in radians per second */
    const turnSpeed = playerConfigRef.turnSpeed; // Radians per second
    /* @tweakable Acceleration when thrusting forward (units per second^2) */
    const forwardAcceleration = playerConfigRef.forwardAcceleration; // Units per second^2
    /* @tweakable Deceleration/Braking force (units per second^2) */
    const brakingDeceleration = playerConfigRef.brakingDeceleration; // Units per second^2
    /* @tweakable Vertical speed (units per second) */
    const verticalSpeed = playerConfigRef.verticalSpeed; // Units per second
    /* @tweakable Maximum forward speed (units per second) */
    const maxSpeed = playerConfigRef.maxSpeed;
    /* @tweakable Minimum forward speed (can be 0) */
    const minSpeed = 0; // Assuming no automatic reverse for now


    // --- Rotation (Yaw) ---
    if (keyboardState['KeyA'] || keyboardState['ArrowLeft']) { // Add arrow keys
        playerMesh.rotation.y += turnSpeed * delta;
    }
    if (keyboardState['KeyD'] || keyboardState['ArrowRight']) { // Add arrow keys
        playerMesh.rotation.y -= turnSpeed * delta;
    }

    // --- Forward/Backward Acceleration ---
    let accelerationInput = 0;
    if (keyboardState['KeyW'] || keyboardState['ArrowUp']) { // Add arrow keys
        accelerationInput = 1.0;
    } else if (keyboardState['KeyS'] || keyboardState['ArrowDown']) { // Add arrow keys
        accelerationInput = -1.0; // Represents braking/deceleration input
    }

    // Calculate acceleration based on input
    let currentAcceleration = 0;
    if (accelerationInput > 0) {
        currentAcceleration = forwardAcceleration;
    } else if (accelerationInput < 0) {
        // Apply braking only if moving forward
        if (currentForwardSpeed > 0.1) { // Add small threshold
             currentAcceleration = -brakingDeceleration;
        } else {
             currentForwardSpeed = 0; // Stop completely if braking at near-zero speed
        }
    }

    // Update forward speed based on acceleration
    currentForwardSpeed += currentAcceleration * delta;

    // Apply damping if no acceleration input is active
    // We calculate per-frame damping factor
    const frameDamping = Math.pow(playerConfigRef.dampingBase, delta);
    if (accelerationInput === 0 && currentForwardSpeed > 0) {
         currentForwardSpeed *= frameDamping;
    }
    // Clamp speed
    currentForwardSpeed = Math.max(minSpeed, Math.min(currentForwardSpeed, maxSpeed));


    // --- Calculate Velocity vector ---
    const forwardDirection = new THREE.Vector3(0, 0, -1); // Local forward direction
    forwardDirection.applyQuaternion(playerMesh.quaternion); // Rotate to world space
    velocity.copy(forwardDirection).multiplyScalar(currentForwardSpeed); // Set velocity based on speed


    // --- Vertical Movement ---
    let verticalInput = 0;
    if (keyboardState['Space']) {
        verticalInput = 1.0;
    }
    if (keyboardState['ShiftLeft'] || keyboardState['ShiftRight']) {
        verticalInput = -1.0;
    }
    // Apply vertical movement directly to position for now (could integrate into velocity)
    const verticalChange = verticalInput * verticalSpeed * delta;
    playerMesh.position.y += verticalChange;


    // --- Apply Velocity to Position ---
    playerMesh.position.addScaledVector(velocity, delta);


    // --- Prevent going below minimum altitude ---
    /* @tweakable Minimum Y altitude the plane can reach */
    const minY = playerConfigRef.minAltitude;
    playerMesh.position.y = Math.max(playerMesh.position.y, minY);

    // --- (Optional) Apply damping to velocity vector directly (alternative approach) ---
    // velocity.multiplyScalar(frameDamping); // Apply damping to all components
    // playerMesh.position.addScaledVector(velocity, delta);

}
import * as THREE from 'three';

const keyboardState = {};
let playerMesh;
let playerConfigRef; // Store reference to config for access in update loop
let currentForwardSpeed = 0;
const velocity = new THREE.Vector3(); // Keep track of player velocity for smoother movement/damping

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
    playerGeometry.rotateX(Math.PI / 2); // Rotate to lie flat on XZ plane

    /* @tweakable Player mesh material color */
    const playerMaterial = new THREE.MeshPhongMaterial({ color: config.color, side: THREE.DoubleSide });
    playerMesh = new THREE.Mesh(playerGeometry, playerMaterial);
    playerMesh.position.copy(initialPosition);
    // Point the plane forward initially (along negative Z)
    playerMesh.rotation.y = Math.PI;
    scene.add(playerMesh);

    // Initialize Keyboard Listeners
    window.addEventListener('keydown', (event) => {
        keyboardState[event.code] = true;
    });
    window.addEventListener('keyup', (event) => {
        keyboardState[event.code] = false;
    });

    return {
        player: playerMesh,
        updatePlayerMovement: updatePlayerMovement // Expose the update function
    };
}

// --- Update Loop ---

function updatePlayerMovement(delta, elapsedTime, camera) {
    if (!playerMesh || !playerConfigRef) return;

    /* @tweakable Rate of turning (yaw) in radians per second */
    const turnSpeed = playerConfigRef.turnSpeed * delta;
    /* @tweakable Acceleration when thrusting forward (units per second^2) */
    const forwardAcceleration = playerConfigRef.forwardAcceleration * delta;
    /* @tweakable Deceleration/Braking force (units per second^2) */
    const brakingDeceleration = playerConfigRef.brakingDeceleration * delta;
    /* @tweakable Vertical speed (units per second) */
    const verticalSpeed = playerConfigRef.verticalSpeed * delta;
    /* @tweakable Maximum forward speed (units per second) */
    const maxSpeed = playerConfigRef.maxSpeed;
    /* @tweakable Damping factor for velocity (0-1, lower is more damping) */
    const damping = 1.0 - playerConfigRef.dampingFactor; // Adjust damping factor to be intuitive (higher = more damping)


    // --- Rotation (Yaw) ---
    if (keyboardState['KeyA']) {
        playerMesh.rotation.y += turnSpeed;
    }
    if (keyboardState['KeyD']) {
        playerMesh.rotation.y -= turnSpeed;
    }

    // --- Forward/Backward Acceleration ---
    const forwardDirection = new THREE.Vector3(0, 0, -1); // Local forward direction
    forwardDirection.applyQuaternion(playerMesh.quaternion); // Rotate to world space

    if (keyboardState['KeyW']) {
        // Accelerate forward, clamping to max speed
        currentForwardSpeed += forwardAcceleration;
        currentForwardSpeed = Math.min(currentForwardSpeed, maxSpeed);
    } else if (keyboardState['KeyS']) {
        // Apply brakes/reverse thrust (simple deceleration for now)
        currentForwardSpeed -= brakingDeceleration;
        currentForwardSpeed = Math.max(currentForwardSpeed, 0); // Don't go backwards for now
    } else {
         // If no thrust/brake, gradually slow down due to damping/drag
         // This is handled by the velocity damping below
    }

    // Update velocity based on current speed and direction
    velocity.copy(forwardDirection).multiplyScalar(currentForwardSpeed);


    // --- Vertical Movement ---
    let verticalMovement = 0;
    if (keyboardState['Space']) {
        verticalMovement += verticalSpeed;
    }
    if (keyboardState['ShiftLeft'] || keyboardState['ShiftRight']) {
        verticalMovement -= verticalSpeed;
    }
    // Apply vertical movement directly for now, could be integrated into velocity later
    playerMesh.position.y += verticalMovement;


    // --- Apply Velocity & Damping ---
     // Apply damping to the horizontal velocity component
    velocity.x *= damping;
    velocity.z *= damping;
    // Also damp the current forward speed if player is not accelerating
    if (!keyboardState['KeyW']) {
       currentForwardSpeed *= damping;
    }


    // Update position based on velocity
    playerMesh.position.addScaledVector(velocity, delta);


    // --- Prevent going below a minimum altitude ---
    /* @tweakable Minimum Y altitude the plane can reach */
    const minY = playerConfigRef.minAltitude;
    playerMesh.position.y = Math.max(playerMesh.position.y, minY);

    // Make camera potentially look slightly ahead based on speed? (Optional for later)
}
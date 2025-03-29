import * as THREE from 'three';

const keyboardState = {};
let playerMesh;
let playerConfigRef; // Store reference to config for access in update loop
let velocityY = 0; // Vertical velocity for gravity/flying
let isGrounded = false;

// --- Initialization ---

export function initPlayer(scene, config, initialPosition) {
    playerConfigRef = config; // Store config

    const playerGeometry = new THREE.BoxGeometry(config.size.width, config.size.height, config.size.depth);
    /* @tweakable Player mesh material color */
    const playerMaterial = new THREE.MeshPhongMaterial({ color: config.color });
    playerMesh = new THREE.Mesh(playerGeometry, playerMaterial);
    playerMesh.position.copy(initialPosition);
    scene.add(playerMesh);

    // Initialize Keyboard Listeners
    window.addEventListener('keydown', (event) => {
        keyboardState[event.code] = true;
    });
    window.addEventListener('keyup', (event) => {
        keyboardState[event.code] = false;
    });

    // Set initial grounded state
    const groundY = 0; // Assuming ground is at Y=0
    const minY = groundY + playerConfigRef.size.height / 2;
    isGrounded = playerMesh.position.y <= minY;
    velocityY = 0;


    return {
        player: playerMesh,
        updatePlayerMovement: updatePlayerMovement // Expose the update function
    };
}

// --- Update Loop ---

function updatePlayerMovement(delta, elapsedTime, camera) {
    if (!playerMesh || !playerConfigRef) return false;

    /* @tweakable Player horizontal movement speed (units per second) */
    const moveSpeed = playerConfigRef.horizontalSpeed * delta;
    /* @tweakable Player vertical thrust power when holding fly buttons (units/s^2) */
    const thrust = playerConfigRef.verticalThrust * delta;
    /* @tweakable Downward acceleration when falling (units/s^2) */
    const gravity = playerConfigRef.gravity * delta;
    /* @tweakable Maximum vertical speed when falling (units/s) */
    const maxFallSpeed = playerConfigRef.maxFallSpeed;
    /* @tweakable Maximum vertical speed when flying up (units/s) */
    const maxFlySpeed = playerConfigRef.maxFlySpeed;

    const moveDirection = new THREE.Vector3();
    let isMovingHorizontally = false;

    // --- Horizontal Movement (relative to camera) ---
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();

    camera.getWorldDirection(forward);
    forward.y = 0; // Project onto XZ plane
    forward.normalize();
    right.crossVectors(camera.up, forward).normalize(); // Get right vector based on camera's up and forward

    if (keyboardState['KeyW']) {
        moveDirection.add(forward);
        isMovingHorizontally = true;
    }
    if (keyboardState['KeyS']) {
        moveDirection.sub(forward);
        isMovingHorizontally = true;
    }
    if (keyboardState['KeyA']) {
        moveDirection.add(right); // Move left relative to camera
        isMovingHorizontally = true;
    }
    if (keyboardState['KeyD']) {
        moveDirection.sub(right); // Move right relative to camera
        isMovingHorizontally = true;
    }

    moveDirection.normalize(); // Ensure consistent speed regardless of diagonal movement
    playerMesh.position.addScaledVector(moveDirection, moveSpeed);

    // --- Vertical Movement (Physics Based) ---
    const groundY = 0; // Define ground level
    /* @tweakable Minimum Y position the player can reach (usually half height) */
    const minY = groundY + playerConfigRef.size.height / 2;

    // Apply gravity if not grounded
    if (!isGrounded) {
        velocityY -= gravity;
    }

    // Apply thrust based on input
    if (keyboardState['Space']) {
        velocityY += thrust;
        isGrounded = false; // No longer grounded if thrusting up
    }
    if (keyboardState['ShiftLeft'] || keyboardState['ShiftRight']) {
        // Allow downward thrust only if not grounded or if already moving down
        if (!isGrounded || velocityY < 0) {
             velocityY -= thrust;
        }
        isGrounded = false; // No longer grounded if thrusting down
    }

    // Clamp vertical speed
    velocityY = Math.max(velocityY, -maxFallSpeed); // Clamp falling speed
    velocityY = Math.min(velocityY, maxFlySpeed);   // Clamp flying speed

    // Calculate potential new Y position
    let nextY = playerMesh.position.y + velocityY * delta;
    let baseHeightForBobbing = minY; // Base height if grounded

    // Check for ground collision
    if (nextY <= minY) {
        nextY = minY; // Land on ground
        if (velocityY < 0) { // Only reset velocity if moving downwards
           velocityY = 0; // Stop vertical movement
        }
        isGrounded = true;
    } else {
        isGrounded = false; // Player is in the air
        baseHeightForBobbing = nextY; // Base height is current flying height if not grounded
    }


    // --- Apply Bobbing (if enabled, grounded, and moving) ---
    let finalY = nextY;
    /* @tweakable Enable player bobbing animation */
    if (playerConfigRef.enableBobbing && isGrounded && isMovingHorizontally) {
        /* @tweakable Amplitude of the player bobbing animation */
        const bobOffset = Math.sin(elapsedTime * playerConfigRef.bobbingSpeed) * playerConfigRef.bobbingAmplitude;
        finalY = minY + bobOffset; // Apply bobbing relative to ground level
    }

    // Apply final position
    playerMesh.position.y = finalY;


    return isMovingHorizontally; // Return true if WASD keys were pressed
}
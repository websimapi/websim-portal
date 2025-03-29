import * as THREE from 'three';

const keyboardState = {};
let playerMesh;
let playerConfigRef; // Store reference to config for access in update loop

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

    return {
        player: playerMesh,
        updatePlayerMovement: updatePlayerMovement // Expose the update function
    };
}

// --- Update Loop ---

function updatePlayerMovement(delta, elapsedTime, camera) {
    if (!playerMesh || !playerConfigRef) return;

    /* @tweakable Player horizontal movement speed (units per second) */
    const moveSpeed = playerConfigRef.horizontalSpeed * delta;
    /* @tweakable Player vertical movement (fly) speed (units per second) */
    const flySpeed = playerConfigRef.verticalSpeed * delta;
    const moveDirection = new THREE.Vector3();

    // --- Horizontal Movement (relative to camera) ---
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();

    camera.getWorldDirection(forward);
    forward.y = 0; // Project onto XZ plane
    forward.normalize();
    right.crossVectors(camera.up, forward).normalize(); // Get right vector based on camera's up and forward

    if (keyboardState['KeyW']) {
        moveDirection.add(forward);
    }
    if (keyboardState['KeyS']) {
        moveDirection.sub(forward);
    }
    if (keyboardState['KeyA']) {
        moveDirection.add(right); // Move left relative to camera
    }
    if (keyboardState['KeyD']) {
        moveDirection.sub(right); // Move right relative to camera
    }

    moveDirection.normalize(); // Ensure consistent speed regardless of diagonal movement
    playerMesh.position.addScaledVector(moveDirection, moveSpeed);

    // --- Vertical Movement (Flying) ---
    let verticalMovement = 0;
    if (keyboardState['Space']) {
        verticalMovement += flySpeed;
    }
    if (keyboardState['ShiftLeft'] || keyboardState['ShiftRight']) {
        verticalMovement -= flySpeed;
    }

    // --- Apply Bobbing (if enabled and not flying) ---
    const isFlying = keyboardState['Space'] || keyboardState['ShiftLeft'] || keyboardState['ShiftRight'];
    let yPosition = playerMesh.position.y; // Start with current y

    if (isFlying) {
        yPosition += verticalMovement;
    } else {
        // Apply bobbing only when not actively flying up/down
        /* @tweakable Enable player bobbing animation */
        if (playerConfigRef.enableBobbing) {
             // Calculate bobbing offset based on a base height
            const baseHeight = playerConfigRef.size.height / 2;
            /* @tweakable Amplitude of the player bobbing animation */
            const bobOffset = Math.sin(elapsedTime * playerConfigRef.bobbingSpeed) * playerConfigRef.bobbingAmplitude;
            yPosition = baseHeight + bobOffset; // Set y based on bobbing
        } else {
            // If bobbing is disabled and not flying, keep player at base height
            yPosition = playerConfigRef.size.height / 2;
        }
    }

     // Prevent player from going below ground (adjust if ground is not at y=0)
     /* @tweakable Minimum Y position the player can reach (usually half height) */
     const minY = playerConfigRef.size.height / 2;
     playerMesh.position.y = Math.max(yPosition, minY);
}
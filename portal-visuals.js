import * as THREE from 'three';

/**
 * Creates the visual representation of a portal (ring, inner surface, particles).
 * @param {object} config - Portal data object from the database (merged with defaults).
 * @returns {THREE.Group} The portal group containing all visual elements.
 */
export function createPortalVisuals(config) {
    const portalGroup = new THREE.Group();
    // Convert plain object position/rotation from DB back to THREE objects
    portalGroup.position.set(config.position.x, config.position.y, config.position.z);
    // Apply rotation - Euler order might matter depending on expected behavior
    portalGroup.rotation.set(config.rotation.x, config.rotation.y, config.rotation.z, 'YXZ');
    portalGroup.userData = { portalId: config.id, config: config }; // Store ID and config for later reference

    // --- Torus Ring ---
    const portalGeometry = new THREE.TorusGeometry(
        config.torusGeometry.radius, config.torusGeometry.tube,
        config.torusGeometry.radialSegments, config.torusGeometry.tubularSegments
    );
    const portalMaterial = new THREE.MeshPhongMaterial({
        color: config.color,
        emissive: config.color, // Make it glow with its own color
        transparent: true,
        opacity: config.ringOpacity,
        side: THREE.DoubleSide // Render both sides
    });
    const portal = new THREE.Mesh(portalGeometry, portalMaterial);
    portalGroup.add(portal);

    // --- Inner Surface ---
    const portalInnerGeometry = new THREE.CircleGeometry(
        config.innerGeometry.radius, config.innerGeometry.segments
    );
    const portalInnerMaterial = new THREE.MeshBasicMaterial({
        color: config.color,
        transparent: true,
        opacity: config.innerSurfaceOpacity,
        side: THREE.DoubleSide
    });
    const portalInner = new THREE.Mesh(portalInnerGeometry, portalInnerMaterial);
    portalInner.name = "portalInner"; // Keep name for potential specific interactions
    portalGroup.add(portalInner);

    // --- Particle System ---
    const particleCount = config.particleConfig.count;
    const particles = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const baseColor = new THREE.Color(config.color);
    const radius = config.torusGeometry.radius;
    const tube = config.torusGeometry.tube;
    const tubeSpread = tube * config.particleConfig.tubeSpreadFactor;
    const radiusSpread = tube * config.particleConfig.radiusSpreadFactor;

    for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        const angle = Math.random() * Math.PI * 2; // Angle around the Z axis (in local space)
        const particleRadiusOffset = (Math.random() - 0.5) * radiusSpread;
        const particleRadius = radius + particleRadiusOffset;

        // Base position on the main ring (XY plane locally)
        const mainRingX = Math.cos(angle) * particleRadius;
        const mainRingY = Math.sin(angle) * particleRadius;

        // Offset perpendicular to the ring surface and along the ring's circumference (approximated)
        const tubeAngle = Math.random() * Math.PI * 2;
        const zOffset = Math.cos(tubeAngle) * tube * 0.5 * tubeSpread; // Along the tube direction (local Z)
        const radialOffset = Math.sin(tubeAngle) * tube * 0.5 * tubeSpread; // Outward from tube center

        // Apply the radial offset correctly based on the main ring angle
        positions[i3] = mainRingX - Math.sin(angle) * radialOffset;
        positions[i3 + 1] = mainRingY + Math.cos(angle) * radialOffset;
        positions[i3 + 2] = zOffset;

        // Color variation
        const minColorFactor = 1.0 - config.particleConfig.colorVariation;
        const colorFactor = minColorFactor + Math.random() * config.particleConfig.colorVariation;
        colors[i3] = baseColor.r * colorFactor;
        colors[i3 + 1] = baseColor.g * colorFactor;
        colors[i3 + 2] = baseColor.b * colorFactor;
    }

    particles.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particles.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    particles.userData.originalPositions = positions.slice();

    const particleMaterial = new THREE.PointsMaterial({
        size: config.particleConfig.size,
        vertexColors: true,
        transparent: true,
        opacity: config.particleConfig.opacity,
        depthWrite: false // Prevent particles from hiding things behind them unnaturally
    });
    const particleSystem = new THREE.Points(particles, particleMaterial);
    particleSystem.name = "particleSystem";
    portalGroup.add(particleSystem);

    // --- Label (if specified) ---
    if (config.label) {
        const label = createPortalLabel({
            text: config.label,
            fillStyle: config.labelFillStyle || '#' + baseColor.getHexString(),
            font: config.labelFont,
            canvasWidth: config.labelCanvasWidth,
            canvasHeight: config.labelCanvasHeight,
            planeWidth: config.labelPlaneWidth || config.torusGeometry.radius * 1.8, 
            planeHeight: config.labelPlaneHeight || (config.torusGeometry.radius * 1.8) / (config.labelCanvasWidth / config.labelCanvasHeight), 
            yOffset: config.labelYOffset !== undefined ? config.labelYOffset : config.torusGeometry.radius + config.torusGeometry.tube + 5, 
        });
        label.position.y = label.userData.yOffset; // Apply offset stored in userData
        portalGroup.add(label);
    }

    portalGroup.updateMatrixWorld(true); // Ensure matrices are calculated

    return portalGroup;
}

/**
 * Creates a text label mesh for a portal.
 * @param {object} labelConfig - Configuration for the label.
 * @returns {THREE.Mesh} The label mesh.
 */
export function createPortalLabel(labelConfig) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.width = labelConfig.canvasWidth;
    canvas.height = labelConfig.canvasHeight;

    // Fully transparent background
    context.fillStyle = 'rgba(0,0,0,0)';
    context.fillRect(0, 0, canvas.width, canvas.height);

    // Draw text
    context.fillStyle = labelConfig.fillStyle;
    context.font = labelConfig.font;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(labelConfig.text, canvas.width / 2, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;

    const labelGeometry = new THREE.PlaneGeometry(labelConfig.planeWidth, labelConfig.planeHeight);
    const labelMaterial = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false // Don't obscure things behind it
    });
    const labelMesh = new THREE.Mesh(labelGeometry, labelMaterial);
    labelMesh.userData = {
        yOffset: labelConfig.yOffset, 
        isBillboard: true // Flag for main animation loop to handle rotation
     };

    return labelMesh;
}

/**
 * Animates the particles of a single portal.
 * @param {THREE.Points} particleSystem - The particle system mesh.
 * @param {number} elapsedTime - Total time elapsed.
 * @param {object} config - The portal's configuration object (containing particleConfig).
 * @param {number} delta - Time since last frame.
 */
export function animatePortalParticles(particleSystem, elapsedTime, config, delta) {
    if (!particleSystem || !particleSystem.geometry.attributes.position || !particleSystem.geometry.userData.originalPositions) {
        return;
    }

    const positions = particleSystem.geometry.attributes.position.array;
    const originalPositions = particleSystem.geometry.userData.originalPositions;
    const count = positions.length / 3;

    if (originalPositions.length !== positions.length) {
        return; 
    }

    const pConfig = config.particleConfig;
    const freq = pConfig.oscillationFreq;
    const amp = pConfig.oscillationAmplitude * pConfig.animationSpeed; 
    const phase = pConfig.phaseMultiplier;
    const swirl = pConfig.swirlSpeed * pConfig.animationSpeed; 

    for (let i = 0; i < count; i++) {
        const i3 = i * 3;

        const timeOffset = elapsedTime * freq + i * phase;
        const oscillationFactor = Math.sin(timeOffset) * amp;

        const originalX = originalPositions[i3];
        const originalY = originalPositions[i3 + 1];
        const originalZ = originalPositions[i3 + 2];
        const originalRadius = Math.sqrt(originalX * originalX + originalY * originalY);

        if (originalRadius > 0.01) { 
            const scaleFactor = 1.0 + oscillationFactor;
            positions[i3] = originalX * scaleFactor;
            positions[i3 + 1] = originalY * scaleFactor;
            const zAmpFactor = 0.5;
            positions[i3 + 2] = originalZ + Math.cos(timeOffset * 0.7) * amp * zAmpFactor; 
        } else {
            positions[i3] = originalX;
            positions[i3 + 1] = originalY;
            positions[i3 + 2] = originalZ;
        }
    }
    particleSystem.geometry.attributes.position.needsUpdate = true;

    particleSystem.rotation.z += swirl * delta;
}
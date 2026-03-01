let lastLesionTime = 0;
const ABLATION_COOLDOWN = 150; // ms

export function tryCreateLesion(position, scene, targetRing) {
    const now = Date.now();
    if (now - lastLesionTime < ABLATION_COOLDOWN) return null;
    lastLesionTime = now;

    // Calculate distance to the target ring (simplified)
    // Target ring is at y = -0.5, radius 1.5
    const distFromCenter = Math.sqrt(position.x ** 2 + position.z ** 2);
    const distFromRing = Math.abs(distFromCenter - 1.5);
    const distFromPlane = Math.abs(position.y - (-0.5));

    const totalDist = Math.sqrt(distFromRing ** 2 + distFromPlane ** 2);

    // Quality score: 100 if on ring, 0 if far away
    const quality = Math.max(0, 100 - (totalDist * 150));

    // Create the visual lesion (scar tissue)
    const geom = new THREE.SphereGeometry(0.12, 12, 12);

    // Color based on quality (green for good, yellow/red for poor)
    let color = 0xffaa00; // Default cauterized
    if (quality > 85) color = 0x00ff88;
    else if (quality > 50) color = 0xffdd00;
    else color = 0xff4422;

    const mat = new THREE.MeshStandardMaterial({
        color: color,
        emissive: color,
        emissiveIntensity: 0.5,
        roughness: 0.3,
        metalness: 0
    });

    const lesion = new THREE.Mesh(geom, mat);
    lesion.position.copy(position);

    // Add a bit of jitter to make it look "organic"
    lesion.scale.setScalar(0.8 + Math.random() * 0.4);

    scene.add(lesion);

    return { quality };
}

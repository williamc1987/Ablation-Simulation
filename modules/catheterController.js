// ============================================
// Catheter Controller Module
// ============================================

import { DIFFICULTIES, GameState } from './gameState.js';

let mouseX = 0;
let mouseY = 0;
let lastPosition = { x: 0, y: 0, z: 0 };

// Track mouse position
window.addEventListener('mousemove', e => {
    mouseX = (e.clientX / window.innerWidth) * 2 - 1;
    mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
});

export function createCatheter(scene) {
    const group = new THREE.Group();

    // Catheter tip (ablation electrode)
    const tipGeom = new THREE.SphereGeometry(0.12, 32, 32);
    const tipMat = new THREE.MeshPhongMaterial({
        color: 0xcccccc,
        specular: 0xffffff,
        shininess: 120,
        emissive: 0x000000
    });
    const tip = new THREE.Mesh(tipGeom, tipMat);
    tip.castShadow = true;
    group.add(tip);

    // Electrode bands
    for (let i = 1; i <= 3; i++) {
        const bandGeom = new THREE.TorusGeometry(0.08, 0.015, 8, 16);
        const bandMat = new THREE.MeshPhongMaterial({
            color: 0xaaaaaa,
            specular: 0xffffff,
            shininess: 80
        });
        const band = new THREE.Mesh(bandGeom, bandMat);
        band.position.z = i * 0.15;
        band.rotation.x = Math.PI / 2;
        group.add(band);
    }

    // Catheter shaft
    const shaftGeom = new THREE.CylinderGeometry(0.05, 0.06, 2, 16);
    const shaftMat = new THREE.MeshPhongMaterial({
        color: 0x222222,
        specular: 0x444444,
        shininess: 30
    });
    const shaft = new THREE.Mesh(shaftGeom, shaftMat);
    shaft.position.z = 1.2;
    shaft.rotation.x = Math.PI / 2;
    group.add(shaft);

    // Force sensor ring (visual indicator)
    const sensorGeom = new THREE.TorusGeometry(0.13, 0.01, 8, 32);
    const sensorMat = new THREE.MeshBasicMaterial({
        color: 0x00ff88,
        transparent: true,
        opacity: 0.6
    });
    const sensor = new THREE.Mesh(sensorGeom, sensorMat);
    sensor.rotation.y = Math.PI / 2;
    group.add(sensor);

    scene.add(group);

    // Store reference to tip for material updates
    group.tip = tip;
    group.sensor = sensor;

    return group;
}

export function updateCatheter(catheter, respOffset, difficulty) {
    const config = DIFFICULTIES[difficulty];

    // Calculate target position from mouse
    const targetX = mouseX * 3.5;
    const targetY = mouseY * 2.5;

    // Add respiratory motion
    const offsetX = respOffset?.x || 0;
    const offsetY = respOffset?.y || 0;
    const offsetZ = respOffset?.z || 0;

    // Smooth movement with lag (simulates catheter manipulation)
    const smoothing = 0.08 * config.stabilityMultiplier;

    // Target with respiratory offset
    const finalTargetX = targetX + offsetX;
    const finalTargetY = targetY + offsetY;
    const finalTargetZ = offsetZ;

    // Apply smoothing
    catheter.position.x += (finalTargetX - catheter.position.x) * smoothing;
    catheter.position.y += (finalTargetY - catheter.position.y) * smoothing;
    catheter.position.z += (finalTargetZ - catheter.position.z) * smoothing * 0.5;

    // Constrain to LA radius (can't go through wall easily)
    const laRadius = config.laRadius;
    const distFromCenter = catheter.position.length();
    if (distFromCenter > laRadius - 0.2) {
        const normal = catheter.position.clone().normalize();
        catheter.position.copy(normal.multiplyScalar(laRadius - 0.2));
    }

    // Calculate velocity for stability calculations
    const dx = catheter.position.x - lastPosition.x;
    const dy = catheter.position.y - lastPosition.y;
    const dz = catheter.position.z - lastPosition.z;
    GameState.catheterVelocity = Math.sqrt(dx * dx + dy * dy + dz * dz) * 60; // Per second

    lastPosition.x = catheter.position.x;
    lastPosition.y = catheter.position.y;
    lastPosition.z = catheter.position.z;

    // Natural rotation based on movement
    catheter.rotation.y = (targetX - catheter.position.x) * 0.15;
    catheter.rotation.x = -(targetY - catheter.position.y) * 0.15;

    // Subtle wobble for realism
    const time = Date.now() * 0.001;
    catheter.rotation.z = Math.sin(time * 2) * 0.02;

    // Update force sensor visual
    if (catheter.sensor) {
        const force = GameState.currentForce || 0;
        if (force >= 10 && force <= 30) {
            catheter.sensor.material.color.setHex(0x00ff88);
        } else if (force > 30) {
            catheter.sensor.material.color.setHex(0xff4444);
        } else {
            catheter.sensor.material.color.setHex(0xffdd00);
        }
        catheter.sensor.material.opacity = Math.min(0.8, force / 50);
    }
}

export function getCatheterTipPosition(catheter) {
    // Get world position of catheter tip
    const tipPos = new THREE.Vector3();
    tipPos.copy(catheter.position);
    return tipPos;
}

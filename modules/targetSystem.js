// ============================================
// Target System Module - WACA Ablation Line Points
// ============================================

import { DIFFICULTIES, GameState } from './gameState.js';

let targetPoints = [];
let currentTargetIndex = 0;
let completedCount = 0;
let targetGroup = null;

const PV_REGIONS = [
    { name: 'Left PVs', targets: [], color: 0x00ff88 },
    { name: 'Right PVs', targets: [], color: 0x00ccff }
];

export function createTargetPoints(scene, difficulty) {
    const config = DIFFICULTIES[difficulty];
    targetGroup = new THREE.Group();
    targetPoints = [];
    currentTargetIndex = 0;
    completedCount = 0;

    // Generate WACA ablation line around left PVs
    const leftPVTargets = generateWACALine(
        { x: -1.0, y: 0.2, z: -0.4 }, // Center between LSPV and LIPV
        config.laRadius * 0.55,
        Math.floor(config.targetCount / 2),
        'Left PVs'
    );

    // Generate WACA ablation line around right PVs
    const rightPVTargets = generateWACALine(
        { x: 1.0, y: 0.2, z: -0.4 },
        config.laRadius * 0.55,
        Math.ceil(config.targetCount / 2),
        'Right PVs'
    );

    targetPoints = [...leftPVTargets, ...rightPVTargets];

    // Create visual markers for each target
    targetPoints.forEach((target, index) => {
        createTargetMarker(target, index);
    });

    scene.add(targetGroup);

    // Create the glowing ablation line rings
    createAblationLineRings(scene, config);

    return targetPoints;
}

function generateWACALine(center, radius, pointCount, regionName) {
    const targets = [];

    for (let i = 0; i < pointCount; i++) {
        const angle = (i / pointCount) * Math.PI * 2;

        // Elliptical shape (taller than wide)
        const x = center.x + Math.cos(angle) * radius * 0.8;
        const y = center.y + Math.sin(angle) * radius * 1.2;
        const z = center.z + Math.sin(angle * 2) * 0.1; // Slight depth variation

        targets.push({
            id: `${regionName}-${i}`,
            name: `${regionName} - Point ${i + 1}/${pointCount}`,
            position: new THREE.Vector3(x, y, z),
            region: regionName,
            completed: false,
            quality: null,
            index: targets.length
        });
    }

    return targets;
}

function createTargetMarker(target, index) {
    // Outer ring (target indicator)
    const ringGeom = new THREE.TorusGeometry(0.15, 0.02, 8, 32);
    const ringMat = new THREE.MeshBasicMaterial({
        color: target.region === 'Left PVs' ? 0x00ff88 : 0x00ccff,
        transparent: true,
        opacity: 0.7
    });
    const ring = new THREE.Mesh(ringGeom, ringMat);
    ring.position.copy(target.position);
    ring.lookAt(0, 0, 5); // Face camera

    // Inner dot
    const dotGeom = new THREE.SphereGeometry(0.05, 16, 16);
    const dotMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.5
    });
    const dot = new THREE.Mesh(dotGeom, dotMat);
    dot.position.copy(target.position);

    // Pulsing animation
    ring.userData.baseScale = 1;
    ring.userData.index = index;

    targetGroup.add(ring);
    targetGroup.add(dot);

    target.marker = ring;
    target.dot = dot;
}

function createAblationLineRings(scene, config) {
    // Left PV WACA Ring
    const leftRingGeom = new THREE.TorusGeometry(config.laRadius * 0.55, 0.03, 16, 64);
    const leftRingMat = new THREE.MeshBasicMaterial({
        color: 0x00ff88,
        transparent: true,
        opacity: 0.3
    });
    const leftRing = new THREE.Mesh(leftRingGeom, leftRingMat);
    leftRing.position.set(-1.0 * config.laRadius * 0.4, 0.2, -0.4);
    leftRing.scale.set(0.8, 1.2, 1); // Elliptical
    scene.add(leftRing);

    // Right PV WACA Ring
    const rightRingGeom = new THREE.TorusGeometry(config.laRadius * 0.55, 0.03, 16, 64);
    const rightRingMat = new THREE.MeshBasicMaterial({
        color: 0x00ccff,
        transparent: true,
        opacity: 0.3
    });
    const rightRing = new THREE.Mesh(rightRingGeom, rightRingMat);
    rightRing.position.set(1.0 * config.laRadius * 0.4, 0.2, -0.4);
    rightRing.scale.set(0.8, 1.2, 1);
    scene.add(rightRing);
}

export function getNextTarget() {
    // Find next uncompleted target
    for (let i = 0; i < targetPoints.length; i++) {
        const idx = (currentTargetIndex + i) % targetPoints.length;
        if (!targetPoints[idx].completed) {
            return targetPoints[idx];
        }
    }
    return null;
}

export function checkTargetHit(catheterPos, target, ablationIndex) {
    if (!target || target.completed) {
        return { hit: false };
    }

    const distance = catheterPos.distanceTo(target.position);
    const hitRadius = 0.25; // Tolerance for hitting target

    if (distance <= hitRadius && ablationIndex >= 350) {
        // Determine quality based on AI value
        let quality;
        if (ablationIndex >= 450 && ablationIndex <= 500) {
            quality = 'excellent';
        } else if (ablationIndex >= 400 && ablationIndex < 450) {
            quality = 'good';
        } else if (ablationIndex >= 350 && ablationIndex < 400) {
            quality = 'fair';
        } else {
            quality = 'poor'; // AI > 500 is also suboptimal
        }

        // Mark target as completed
        target.completed = true;
        target.quality = quality;
        completedCount++;

        // Update visual marker
        updateTargetMarker(target, quality);

        // Move to next target
        currentTargetIndex = (currentTargetIndex + 1) % targetPoints.length;

        // Update PV progress on map
        updatePVProgressUI(target.region);

        return {
            hit: true,
            quality,
            distance,
            ablationIndex
        };
    }

    return { hit: false, distance };
}

function updateTargetMarker(target, quality) {
    const colors = {
        excellent: 0x00ff88,
        good: 0x66dd66,
        fair: 0xffdd00,
        poor: 0xff4444
    };

    if (target.marker) {
        target.marker.material.color.setHex(colors[quality]);
        target.marker.material.opacity = 1;
        target.marker.scale.setScalar(0.8); // Shrink completed targets
    }

    if (target.dot) {
        target.dot.material.color.setHex(colors[quality]);
        target.dot.material.opacity = 1;
    }
}

function updatePVProgressUI(region) {
    const regionTargets = targetPoints.filter(t => t.region === region);
    const completed = regionTargets.filter(t => t.completed).length;
    const total = regionTargets.length;
    const progress = completed / total;

    // Update SVG progress circles
    const circumference = region === 'Left PVs' ? 157 : 157; // 2πr
    const dashArray = `${circumference * progress} ${circumference * (1 - progress)}`;

    if (region === 'Left PVs') {
        const lspvProgress = document.getElementById('lspv-progress');
        const lipvProgress = document.getElementById('lipv-progress');
        if (lspvProgress) lspvProgress.style.strokeDasharray = dashArray;
        if (lipvProgress) lipvProgress.style.strokeDasharray = dashArray;
    } else {
        const rspvProgress = document.getElementById('rspv-progress');
        const ripvProgress = document.getElementById('ripv-progress');
        if (rspvProgress) rspvProgress.style.strokeDasharray = dashArray;
        if (ripvProgress) ripvProgress.style.strokeDasharray = dashArray;
    }
}

export function getTargetProgress() {
    const total = targetPoints.length;
    const completed = completedCount;
    const currentTarget = getNextTarget();

    let distance = Infinity;
    if (currentTarget && GameState.catheterLight) {
        const catheterPos = GameState.catheterLight.position;
        distance = catheterPos.distanceTo(currentTarget.position) * 10; // Convert to mm
    }

    return {
        total,
        completed,
        currentTarget,
        distance
    };
}

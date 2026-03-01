// ============================================
// Lesion Manager Module
// ============================================

import { GameState } from './gameState.js';

let lesionMeshes = [];

export function createLesion(scene, position, quality) {
    // Create the visual lesion (ablation scar)
    const baseSize = 0.12;
    const sizeVariation = (Math.random() - 0.5) * 0.04;

    const geometry = new THREE.SphereGeometry(baseSize + sizeVariation, 16, 16);

    // Color based on quality
    const colors = {
        excellent: { base: 0x00ff88, emissive: 0x00aa44 },
        good: { base: 0x66dd66, emissive: 0x44aa44 },
        fair: { base: 0xffdd00, emissive: 0xaa8800 },
        poor: { base: 0xff4444, emissive: 0xaa2222 }
    };

    const colorConfig = colors[quality] || colors.fair;

    const material = new THREE.MeshStandardMaterial({
        color: colorConfig.base,
        emissive: colorConfig.emissive,
        emissiveIntensity: 0.6,
        roughness: 0.4,
        metalness: 0.1,
        transparent: true,
        opacity: 0.9
    });

    const lesion = new THREE.Mesh(geometry, material);
    lesion.position.copy(position);

    // Add slight random offset for organic look
    lesion.position.x += (Math.random() - 0.5) * 0.03;
    lesion.position.y += (Math.random() - 0.5) * 0.03;
    lesion.position.z += (Math.random() - 0.5) * 0.02;

    // Flatten slightly (lesions are not perfect spheres)
    lesion.scale.z = 0.6 + Math.random() * 0.2;

    scene.add(lesion);
    lesionMeshes.push(lesion);

    // Animate the lesion creation
    animateLesionCreation(lesion);

    return lesion;
}

function animateLesionCreation(lesion) {
    // Start small and grow
    lesion.scale.setScalar(0.01);

    const targetScale = {
        x: lesion.scale.x,
        y: lesion.scale.y,
        z: lesion.scale.z * 0.6
    };

    let progress = 0;
    const animate = () => {
        progress += 0.1;
        if (progress >= 1) {
            lesion.scale.set(targetScale.x, targetScale.y, targetScale.z);
            return;
        }

        const eased = 1 - Math.pow(1 - progress, 3); // Ease out cubic
        lesion.scale.set(
            targetScale.x * eased,
            targetScale.y * eased,
            targetScale.z * eased
        );

        // Brief bright flash
        if (progress < 0.3) {
            lesion.material.emissiveIntensity = 1.5 - progress * 3;
        } else {
            lesion.material.emissiveIntensity = 0.6;
        }

        requestAnimationFrame(animate);
    };

    animate();
}

export function updateLesionStats(quality) {
    if (!GameState.lesionStats) {
        GameState.lesionStats = { excellent: 0, good: 0, fair: 0, poor: 0 };
    }

    GameState.lesionStats[quality]++;
}

export function getLesionCount() {
    const stats = GameState.lesionStats;
    return stats.excellent + stats.good + stats.fair + stats.poor;
}

export function getContiguity() {
    // Calculate contiguity score based on lesion placement
    // For simplicity, based on ratio of good+ lesions
    const stats = GameState.lesionStats;
    const total = getLesionCount();
    if (total === 0) return 100;

    const goodOrBetter = stats.excellent + stats.good + stats.fair;
    return Math.round((goodOrBetter / total) * 100);
}

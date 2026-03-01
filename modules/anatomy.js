// ============================================
// Anatomy Module - LA and PV Geometry
// ============================================

import { DIFFICULTIES, GameState } from './gameState.js';

let anatomyGroup = null;
let esophagusMesh = null;
let pvMeshes = {};

export function createAnatomy(scene, difficulty) {
    const config = DIFFICULTIES[difficulty];
    anatomyGroup = new THREE.Group();

    // Create Left Atrium shell
    const laGeometry = new THREE.SphereGeometry(config.laRadius, 64, 64);
    const laMaterial = new THREE.MeshPhongMaterial({
        color: 0x1a2a4a,
        transparent: true,
        opacity: 0.15,
        side: THREE.BackSide,
        shininess: 80
    });
    const leftAtrium = new THREE.Mesh(laGeometry, laMaterial);
    anatomyGroup.add(leftAtrium);

    // Add wireframe overlay
    const wireframeMaterial = new THREE.MeshBasicMaterial({
        color: 0x2a4a6a,
        wireframe: true,
        transparent: true,
        opacity: 0.08
    });
    const wireframe = new THREE.Mesh(laGeometry.clone(), wireframeMaterial);
    anatomyGroup.add(wireframe);

    // Create pulmonary vein ostia
    createPulmonaryVeins(anatomyGroup, config, difficulty);

    // Create esophagus (danger zone)
    esophagusMesh = createEsophagus(anatomyGroup, config, difficulty);

    scene.add(anatomyGroup);

    return {
        group: anatomyGroup,
        leftAtrium,
        esophagus: esophagusMesh,
        pvMeshes
    };
}

function createPulmonaryVeins(group, config, difficulty) {
    const pvConfig = {
        lspv: { x: -1.2, y: 0.8, z: -0.5, radius: 0.6, name: 'LSPV' },
        lipv: { x: -1.0, y: -0.6, z: -0.3, radius: 0.5, name: 'LIPV' },
        rspv: { x: 1.2, y: 0.8, z: -0.5, radius: 0.6, name: 'RSPV' },
        ripv: { x: 1.0, y: -0.6, z: -0.3, radius: 0.5, name: 'RIPV' }
    };

    // For expert mode with common left trunk variant
    if (difficulty === 'expert') {
        pvConfig.lspv.y = 0.4;
        pvConfig.lipv.y = -0.2;
        pvConfig.lspv.radius = 0.8;
    }

    Object.entries(pvConfig).forEach(([key, pv]) => {
        // PV ostium (darker opening)
        const ostiumGeom = new THREE.CircleGeometry(pv.radius, 32);
        const ostiumMat = new THREE.MeshBasicMaterial({
            color: 0x0a1525,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9
        });
        const ostium = new THREE.Mesh(ostiumGeom, ostiumMat);

        // Position and orient toward center
        ostium.position.set(pv.x * config.laRadius * 0.7, pv.y * config.laRadius * 0.6, pv.z);
        ostium.lookAt(0, 0, 0);

        // PV tube extending outward
        const tubeGeom = new THREE.CylinderGeometry(pv.radius, pv.radius * 0.8, 1.5, 32, 1, true);
        const tubeMat = new THREE.MeshPhongMaterial({
            color: 0x1a2a4a,
            transparent: true,
            opacity: 0.3,
            side: THREE.BackSide
        });
        const tube = new THREE.Mesh(tubeGeom, tubeMat);
        tube.position.copy(ostium.position);
        tube.lookAt(0, 0, 0);
        tube.rotateX(Math.PI / 2);
        tube.position.add(ostium.position.clone().normalize().multiplyScalar(0.7));

        group.add(ostium);
        group.add(tube);

        pvMeshes[key] = { ostium, tube, config: pv };
    });
}

function createEsophagus(group, config, difficulty) {
    // Esophagus positioned posterior to LA
    const esoRadius = difficulty === 'expert' ? 0.45 : 0.35;
    const esoGeom = new THREE.CylinderGeometry(esoRadius, esoRadius, 6, 32);
    const esoMat = new THREE.MeshPhongMaterial({
        color: 0xff3333,
        transparent: true,
        opacity: 0.25,
        emissive: 0x330000,
        emissiveIntensity: 0.5
    });

    const esophagus = new THREE.Mesh(esoGeom, esoMat);

    // Position: posterior (negative Z), slightly left of center
    const esoX = difficulty === 'expert' ? -0.3 : -0.2;
    esophagus.position.set(esoX * config.laRadius, 0, -config.laRadius * 0.9);

    // Add danger zone indicator rings
    const ringGeom = new THREE.TorusGeometry(esoRadius + 0.15, 0.02, 8, 32);
    const ringMat = new THREE.MeshBasicMaterial({
        color: 0xff4444,
        transparent: true,
        opacity: 0.4
    });

    for (let i = -2; i <= 2; i++) {
        const ring = new THREE.Mesh(ringGeom, ringMat);
        ring.position.copy(esophagus.position);
        ring.position.y += i * 0.5;
        ring.rotation.x = Math.PI / 2;
        group.add(ring);
    }

    group.add(esophagus);
    return esophagus;
}

export function updateCatheterPosition(catheterPos) {
    // Update the 2D map indicator
    const dot = document.getElementById('catheter-dot');
    if (!dot) return;

    // Map 3D position to 2D SVG coordinates
    // SVG is 200x200, center at 100,100
    const config = DIFFICULTIES[GameState.difficulty];
    const scale = 40 / config.laRadius;

    const svgX = 100 + catheterPos.x * scale;
    const svgY = 100 - catheterPos.y * scale; // Invert Y

    dot.setAttribute('cx', Math.max(20, Math.min(180, svgX)));
    dot.setAttribute('cy', Math.max(20, Math.min(180, svgY)));
}

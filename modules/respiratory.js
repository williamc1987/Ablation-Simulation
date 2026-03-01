// ============================================
// Respiratory Motion Module
// ============================================

import { DIFFICULTIES, GameState } from './gameState.js';

let lastPhase = 0;

export function updateRespiratoryMotion(now, difficulty) {
    const config = DIFFICULTIES[difficulty];

    // Calculate respiratory phase (0 to 2π per breath)
    const phase = (now / 1000) * config.respRate * Math.PI * 2;
    lastPhase = phase;

    // Respiratory motion primarily affects Y (craniocaudal)
    // with slight X (lateral) and Z (AP) components
    const amplitude = config.respAmplitude;

    const offset = {
        x: Math.sin(phase * 0.5) * amplitude * 0.2,  // Lateral sway
        y: Math.sin(phase) * amplitude,               // Main up/down
        z: Math.cos(phase) * amplitude * 0.3         // AP motion
    };

    return offset;
}

export function getRespiratoryOffset() {
    const config = DIFFICULTIES[GameState.difficulty];
    const amplitude = config.respAmplitude;

    return {
        x: Math.sin(lastPhase * 0.5) * amplitude * 0.2,
        y: Math.sin(lastPhase) * amplitude,
        z: Math.cos(lastPhase) * amplitude * 0.3
    };
}

export function getRespiratoryPhase() {
    return lastPhase;
}

export function isInspiration() {
    // Inspiration when derivative of sin is positive
    return Math.cos(lastPhase) > 0;
}

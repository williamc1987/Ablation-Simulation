// ============================================
// Safety System Module
// ============================================

import { DIFFICULTIES, GameState } from './gameState.js';

let dangerCounter = 0;
let esophagealHeatAccumulator = 0;
const DANGER_THRESHOLD = 200;
const STEAM_POP_THRESHOLD = 350;

export function checkSafety(catheterPos, isAblating, esophagusMesh) {
    const config = DIFFICULTIES[GameState.difficulty];
    const result = {
        safe: true,
        warning: false,
        danger: false,
        steamPop: false,
        esophagealWarning: false,
        message: 'ALL CLEAR'
    };

    if (!esophagusMesh) return result;

    // Check distance to esophagus
    const esoPos = esophagusMesh.position;
    const dx = catheterPos.x - esoPos.x;
    const dz = catheterPos.z - esoPos.z;
    const distToEsophagus = Math.sqrt(dx * dx + dz * dz);

    // Danger zone radius (configurable by difficulty)
    const dangerRadius = 0.6 * config.esophagusSensitivity;
    const warningRadius = 1.0 * config.esophagusSensitivity;

    // Update esophageal temperature
    if (isAblating) {
        updateEsophagealTemp(distToEsophagus, config);
    } else {
        // Cooling when not ablating
        coolEsophagus();
    }

    // Check esophageal proximity during ablation
    if (isAblating && distToEsophagus < dangerRadius) {
        dangerCounter += 3;
        result.warning = true;
        result.danger = true;
        result.esophagealWarning = true;
        result.message = '⚠️ ESOPHAGEAL OVERHEATING';

        // Deduct from safety score
        GameState.safetyScore = Math.max(0, GameState.safetyScore - 0.5);
        GameState.warningCount++;

    } else if (isAblating && distToEsophagus < warningRadius) {
        dangerCounter += 1;
        result.warning = true;
        result.esophagealWarning = true;
        result.message = '⚡ NEAR ESOPHAGUS';

    } else {
        // Decay danger counter
        dangerCounter = Math.max(0, dangerCounter - 2);
    }

    // Check for excessive AI (steam pop risk)
    if (isAblating && GameState.currentAI > 550) {
        dangerCounter += 2;
        result.warning = true;
        result.message = '🔥 HIGH AI - REDUCE DURATION';

        if (GameState.currentAI > 600) {
            dangerCounter += 4;
            result.danger = true;
            result.message = '💥 STEAM POP IMMINENT';
        }
    }

    // Check for excessive force
    if (GameState.currentForce > 40) {
        dangerCounter += 1;
        if (!result.warning) {
            result.warning = true;
            result.message = '⚠️ EXCESSIVE FORCE';
        }
    }

    // Check for steam pop
    if (dangerCounter > STEAM_POP_THRESHOLD) {
        result.steamPop = true;
        result.message = '💥 STEAM POP';
    }

    // Check esophageal temperature
    if (GameState.esophagealTemp > 40) {
        result.danger = true;
        result.esophagealWarning = true;
        result.message = '🌡️ ESOPHAGEAL TEMP CRITICAL';
        dangerCounter += 5;
    } else if (GameState.esophagealTemp > 38.5) {
        result.warning = true;
        result.esophagealWarning = true;
        if (!result.danger) {
            result.message = '🌡️ ESOPHAGEAL TEMP ELEVATED';
        }
    }

    result.safe = !result.warning && !result.danger;

    return result;
}

function updateEsophagealTemp(distToEsophagus, config) {
    // Temperature increases when ablating near esophagus
    const proximity = Math.max(0, 1 - distToEsophagus / 1.5);
    const heatRate = proximity * 0.15 * config.esophagusSensitivity;

    esophagealHeatAccumulator += heatRate;

    // Temperature rises from baseline 36.5°C
    GameState.esophagealTemp = 36.5 + esophagealHeatAccumulator;

    // Cap at dangerous level
    GameState.esophagealTemp = Math.min(42, GameState.esophagealTemp);
}

function coolEsophagus() {
    // Gradual cooling
    esophagealHeatAccumulator = Math.max(0, esophagealHeatAccumulator - 0.02);
    GameState.esophagealTemp = 36.5 + esophagealHeatAccumulator;
}

export function updateEsophagealTemp(distToEsophagus, config) {
    // Called from main loop during ablation
    if (arguments.length === 0) {
        // Just update display
        return GameState.esophagealTemp;
    }
}

export function getSafetyStatus() {
    return {
        dangerLevel: dangerCounter / DANGER_THRESHOLD,
        esophagealTemp: GameState.esophagealTemp,
        safetyScore: GameState.safetyScore
    };
}

export function resetSafety() {
    dangerCounter = 0;
    esophagealHeatAccumulator = 0;
    GameState.esophagealTemp = 36.5;
    GameState.safetyScore = 100;
}

// ============================================
// Score System Module
// ============================================

import { GameState } from './gameState.js';

let comboTimeout = null;
const COMBO_TIMEOUT_MS = 2000;

export function addScore(points) {
    GameState.score += points;
    return GameState.score;
}

export function getScore() {
    return GameState.score;
}

export function updateCombo(successful) {
    if (successful) {
        GameState.combo++;
        GameState.maxCombo = Math.max(GameState.maxCombo, GameState.combo);

        // Reset combo timeout
        if (comboTimeout) {
            clearTimeout(comboTimeout);
        }

        comboTimeout = setTimeout(() => {
            GameState.combo = 1;
        }, COMBO_TIMEOUT_MS);

    } else {
        resetCombo();
    }

    return GameState.combo;
}

export function resetCombo() {
    GameState.combo = 1;
    if (comboTimeout) {
        clearTimeout(comboTimeout);
        comboTimeout = null;
    }
}

export function getCombo() {
    return GameState.combo;
}

export function getMaxCombo() {
    return GameState.maxCombo;
}

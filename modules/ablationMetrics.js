// ============================================
// Ablation Metrics Module
// ============================================

import { GameState } from './gameState.js';

let currentAI = 0;
let ablationActive = false;

export function updateAblationMetrics(duration, force, power = 35) {
    // Calculate Ablation Index using VISITAG-style formula
    // AI ≈ k × Power^a × Force^b × Time^c
    // Approximation: AI = 50 × P^0.5 × (F/20)^0.5 × t^0.4

    const k = 50;
    const powerFactor = Math.pow(power, 0.5);
    const forceFactor = Math.pow((force + 5) / 25, 0.5);
    const timeFactor = Math.pow(duration, 0.4);

    currentAI = k * powerFactor * forceFactor * timeFactor;
    GameState.currentAI = currentAI;

    return currentAI;
}

export function resetAblation() {
    currentAI = 0;
    GameState.currentAI = 0;
    ablationActive = false;
}

export function getCurrentAI() {
    return currentAI;
}

export function isAblationActive() {
    return ablationActive;
}

export function setAblationActive(active) {
    ablationActive = active;
}

// Evaluate lesion quality based on AI
export function evaluateLesionQuality(ai) {
    if (ai >= 450 && ai <= 500) return 'excellent';
    if (ai >= 400 && ai < 450) return 'good';
    if (ai >= 350 && ai < 400) return 'fair';
    if (ai >= 300 && ai < 350) return 'poor';
    if (ai > 500) return 'poor'; // Over-ablation
    return null; // Insufficient
}

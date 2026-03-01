// ============================================
// Game State Module
// ============================================

export const DIFFICULTIES = {
    fellow: {
        name: 'Fellow',
        respRate: 0.15,          // Breaths per second (slow)
        respAmplitude: 0.1,     // Movement amplitude
        laRadius: 2.5,          // LA shell radius
        rfPower: 35,            // RF power in watts
        targetCount: 28,        // Number of ablation points
        forceMultiplier: 1.0,
        stabilityMultiplier: 1.2,
        esophagusSensitivity: 0.8
    },
    attending: {
        name: 'Attending',
        respRate: 0.22,
        respAmplitude: 0.2,
        laRadius: 2.8,
        rfPower: 35,
        targetCount: 36,
        forceMultiplier: 1.0,
        stabilityMultiplier: 1.0,
        esophagusSensitivity: 1.0
    },
    expert: {
        name: 'Expert',
        respRate: 0.28,
        respAmplitude: 0.35,
        laRadius: 3.2,
        rfPower: 30,
        targetCount: 44,
        forceMultiplier: 0.8,
        stabilityMultiplier: 0.7,
        esophagusSensitivity: 1.3
    }
};

export const GameState = {
    // Core state
    difficulty: 'attending',
    score: 0,
    combo: 1,
    maxCombo: 1,

    // Time tracking
    startTime: 0,
    elapsedTime: 0,

    // Current metrics
    currentAI: 0,
    currentForce: 0,
    currentStability: 100,

    // Safety
    esophagealTemp: 36.5,
    safetyScore: 100,
    warningCount: 0,

    // Lesion tracking
    lesionStats: {
        excellent: 0,
        good: 0,
        fair: 0,
        poor: 0
    },

    // Achievements
    unlockedAchievements: new Set(),

    // References
    catheterLight: null,
    catheterVelocity: 0
};

export function initGame() {
    GameState.score = 0;
    GameState.combo = 1;
    GameState.maxCombo = 1;
    GameState.startTime = Date.now();
    GameState.elapsedTime = 0;
    GameState.currentAI = 0;
    GameState.currentForce = 0;
    GameState.currentStability = 100;
    GameState.esophagealTemp = 36.5;
    GameState.safetyScore = 100;
    GameState.warningCount = 0;
    GameState.lesionStats = { excellent: 0, good: 0, fair: 0, poor: 0 };
    GameState.unlockedAchievements = new Set();
}

export function setDifficulty(diff) {
    if (DIFFICULTIES[diff]) {
        GameState.difficulty = diff;
    }
}

export function updateTimer(elapsed) {
    GameState.elapsedTime = elapsed;
}

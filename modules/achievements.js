// ============================================
// Achievements Module
// ============================================

import { GameState } from './gameState.js';

const ACHIEVEMENTS = {
    'first-lesion': {
        name: 'First Lesion',
        description: 'Create your first ablation lesion',
        condition: (state) => getLesionCount(state) >= 1
    },
    'speed-demon': {
        name: 'Speed Demon',
        description: 'Create 10 lesions in under 2 minutes',
        condition: (state) => getLesionCount(state) >= 10 && state.elapsedTime < 120000
    },
    'perfect-ten': {
        name: 'Perfect Ten',
        description: 'Create 10 excellent quality lesions',
        condition: (state) => state.lesionStats.excellent >= 10
    },
    'pv-isolated': {
        name: 'PV Isolated',
        description: 'Complete isolation of first pulmonary vein',
        condition: (state) => getLesionCount(state) >= 15
    },
    'full-isolation': {
        name: 'Full Isolation',
        description: 'Complete full pulmonary vein isolation',
        condition: () => false // Triggered manually on game win
    },
    'safety-first': {
        name: 'Safety First',
        description: 'Complete procedure with no safety warnings',
        condition: (state) => state.warningCount === 0 && getLesionCount(state) >= 20
    }
};

function getLesionCount(state) {
    const stats = state.lesionStats;
    return stats.excellent + stats.good + stats.fair + stats.poor;
}

export function checkAchievements(state) {
    Object.entries(ACHIEVEMENTS).forEach(([id, achievement]) => {
        if (!state.unlockedAchievements.has(id) && achievement.condition(state)) {
            unlockAchievement(id);
        }
    });
}

export function unlockAchievement(id) {
    if (GameState.unlockedAchievements.has(id)) return;

    GameState.unlockedAchievements.add(id);

    // Update UI
    const achievementEl = document.querySelector(`[data-achievement="${id}"]`);
    if (achievementEl) {
        achievementEl.classList.remove('locked');
        achievementEl.classList.add('unlocked');
    }

    // Show notification
    showAchievementNotification(ACHIEVEMENTS[id]);
}

function showAchievementNotification(achievement) {
    const container = document.getElementById('feedback-container');
    if (!container) return;

    const notification = document.createElement('div');
    notification.className = 'feedback-popup bonus';
    notification.style.left = '50%';
    notification.style.top = '40%';
    notification.style.transform = 'translateX(-50%)';
    notification.innerHTML = `🏅 ${achievement.name}`;

    container.appendChild(notification);

    setTimeout(() => {
        notification.remove();
    }, 2000);
}

export function getUnlockedAchievements() {
    return Array.from(GameState.unlockedAchievements);
}

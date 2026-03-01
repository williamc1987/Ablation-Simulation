// ============================================
// PVI Ablation Simulator - Main Game Module
// ============================================

// Import modules
import { GameState, DIFFICULTIES, initGame, setDifficulty, updateTimer } from './modules/gameState.js';
import { createAnatomy, updateCatheterPosition } from './modules/anatomy.js';
import { createCatheter, updateCatheter, getCatheterTipPosition } from './modules/catheterController.js';
import { createTargetPoints, getNextTarget, checkTargetHit, getTargetProgress } from './modules/targetSystem.js';
import { createLesion, updateLesionStats } from './modules/lesionManager.js';
import { updateAblationMetrics, resetAblation } from './modules/ablationMetrics.js';
import { checkSafety, updateEsophagealTemp, getSafetyStatus } from './modules/safetySystem.js';
import { updateSignalGraphs } from './modules/signalMonitor.js';
import { updateRespiratoryMotion, getRespiratoryOffset } from './modules/respiratory.js';
import { addScore, getScore, updateCombo, resetCombo } from './modules/scoreSystem.js';
import { checkAchievements, unlockAchievement } from './modules/achievements.js';
import { showFeedback } from './modules/feedback.js';

// Three.js Scene Setup
let scene, camera, renderer;
let catheter, anatomy, targetPoints;
let rfActive = false;
let ablationStartTime = 0;
let gameStartTime = 0;
let isPaused = false;
let isGameOver = false;
let animationId = null;

// DOM Elements
const screens = {
    start: document.getElementById('start-screen'),
    game: document.getElementById('game-screen'),
    gameover: document.getElementById('gameover-screen'),
    success: document.getElementById('success-screen')
};

// Initialize application
document.addEventListener('DOMContentLoaded', init);

function init() {
    setupStartScreen();
    setupEventListeners();
}

function setupStartScreen() {
    // Difficulty selection
    const diffBtns = document.querySelectorAll('.diff-btn');
    diffBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            diffBtns.forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            const diff = btn.dataset.difficulty;
            setDifficulty(diff);
            updatePatientProfile(diff);
        });
    });

    // Start button
    document.getElementById('start-btn').addEventListener('click', startGame);

    // Retry buttons
    document.getElementById('retry-btn')?.addEventListener('click', () => {
        showScreen('start');
    });

    document.getElementById('menu-btn')?.addEventListener('click', () => {
        showScreen('start');
    });

    document.getElementById('replay-btn')?.addEventListener('click', () => {
        showScreen('start');
    });

    document.getElementById('next-level-btn')?.addEventListener('click', () => {
        // Increase difficulty
        const difficulties = ['fellow', 'attending', 'expert'];
        const currentIdx = difficulties.indexOf(GameState.difficulty);
        if (currentIdx < difficulties.length - 1) {
            setDifficulty(difficulties[currentIdx + 1]);
        }
        showScreen('start');
    });

    document.getElementById('resume-btn')?.addEventListener('click', togglePause);
}

function updatePatientProfile(difficulty) {
    const profiles = {
        fellow: { age: 58, bmi: '23.2', laDiameter: '38mm', pvAnatomy: 'Typical' },
        attending: { age: 65, bmi: '28.5', laDiameter: '44mm', pvAnatomy: 'Typical' },
        expert: { age: 72, bmi: '34.8', laDiameter: '52mm', pvAnatomy: 'Common Left Trunk' }
    };

    const profile = profiles[difficulty];
    document.getElementById('patient-age').textContent = profile.age;
    document.getElementById('patient-bmi').textContent = profile.bmi;
    document.getElementById('la-diameter').textContent = profile.laDiameter;
    document.getElementById('pv-anatomy').textContent = profile.pvAnatomy;
}

function setupEventListeners() {
    // Ablation controls
    window.addEventListener('mousedown', (e) => {
        if (!isPaused && !isGameOver && screens.game.classList.contains('active')) {
            rfActive = true;
            ablationStartTime = Date.now();
        }
    });

    window.addEventListener('mouseup', () => {
        if (rfActive) {
            handleAblationEnd();
        }
        rfActive = false;
    });

    // Pause
    window.addEventListener('keydown', (e) => {
        if (e.code === 'Space' && screens.game.classList.contains('active')) {
            e.preventDefault();
            togglePause();
        }
    });

    // Window resize
    window.addEventListener('resize', onWindowResize);
}

function showScreen(screenName) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    screens[screenName].classList.add('active');
}

function startGame() {
    showScreen('game');
    initGame();
    initThreeJS();
    gameStartTime = Date.now();
    isGameOver = false;
    isPaused = false;
    animate();
}

function initThreeJS() {
    const container = document.getElementById('canvas-container');

    // Clear previous if exists
    while (container.firstChild) {
        container.removeChild(container.firstChild);
    }

    // Scene
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050a0f);
    scene.fog = new THREE.Fog(0x050a0f, 8, 20);

    // Camera
    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 2, 7);
    camera.lookAt(0, 0, 0);

    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Lighting
    setupLighting();

    // Create scene elements
    anatomy = createAnatomy(scene, GameState.difficulty);
    catheter = createCatheter(scene);
    targetPoints = createTargetPoints(scene, GameState.difficulty);
}

function setupLighting() {
    // Ambient light
    const ambient = new THREE.AmbientLight(0x404080, 0.4);
    scene.add(ambient);

    // Main directional light
    const mainLight = new THREE.DirectionalLight(0xffffff, 0.8);
    mainLight.position.set(5, 10, 5);
    mainLight.castShadow = true;
    scene.add(mainLight);

    // Rim lights for drama
    const rimLight1 = new THREE.PointLight(0x00f2ff, 0.5, 10);
    rimLight1.position.set(-5, 3, -3);
    scene.add(rimLight1);

    const rimLight2 = new THREE.PointLight(0x7b61ff, 0.3, 10);
    rimLight2.position.set(5, -2, 3);
    scene.add(rimLight2);

    // Catheter glow light
    GameState.catheterLight = new THREE.PointLight(0x00f2ff, 0.5, 3);
    scene.add(GameState.catheterLight);
}

function animate() {
    if (isGameOver) return;

    animationId = requestAnimationFrame(animate);

    if (isPaused) {
        renderer.render(scene, camera);
        return;
    }

    const now = Date.now();
    const deltaTime = 1 / 60; // Approximate

    // Update timer
    updateTimer(now - gameStartTime);
    updateTimerDisplay();

    // Update respiratory motion
    const respOffset = updateRespiratoryMotion(now, GameState.difficulty);
    updateRespiratoryUI(respOffset);

    // Update catheter with respiratory offset
    updateCatheter(catheter, respOffset, GameState.difficulty);
    const catheterPos = getCatheterTipPosition(catheter);

    // Update catheter light position
    if (GameState.catheterLight) {
        GameState.catheterLight.position.copy(catheterPos);
    }

    // Update anatomical map indicator
    updateCatheterPosition(catheterPos);

    // Get current stability
    const stability = calculateStability(respOffset, catheterPos);
    updateStabilityUI(stability);

    // Handle ablation
    if (rfActive) {
        handleActiveAblation(now, catheterPos, stability);
    } else {
        resetAblation();
        updateAblationUI(0, 0);
    }

    // Safety checks
    const safetyResult = checkSafety(catheterPos, rfActive, anatomy.esophagus);
    updateSafetyUI(safetyResult);

    if (safetyResult.steamPop) {
        triggerGameOver('steam-pop');
        return;
    }

    // Update signals
    updateSignalGraphs(rfActive, GameState.currentForce, GameState.currentAI);

    // Update esophageal temp display
    updateEsophagealTempUI();

    // Check for win condition
    const progress = getTargetProgress();
    updateProgressUI(progress);

    if (progress.completed === progress.total && progress.total > 0) {
        triggerSuccess();
        return;
    }

    // Check achievements
    checkAchievements(GameState);

    renderer.render(scene, camera);
}

function handleActiveAblation(now, catheterPos, stability) {
    const durationSec = (now - ablationStartTime) / 1000;

    // Calculate force based on position and stability
    const forceBase = calculateForce(catheterPos);
    const forceFinal = forceBase * (0.5 + stability * 0.5);
    GameState.currentForce = forceFinal;

    // Calculate AI using the VISITAG formula approximation
    // AI ≈ k × (Power^0.5) × (Force/20)^0.5 × Time^0.33
    const power = DIFFICULTIES[GameState.difficulty].rfPower;
    GameState.currentAI = 50 * Math.pow(power, 0.5) * Math.pow((forceFinal + 5) / 25, 0.5) * Math.pow(durationSec, 0.4);

    // Update catheter visual (glow when ablating)
    if (catheter.tip) {
        catheter.tip.material.emissive.setHex(0xffaa00);
        catheter.tip.material.emissiveIntensity = 0.5 + Math.sin(now * 0.01) * 0.2;
    }

    if (GameState.catheterLight) {
        GameState.catheterLight.intensity = 1.5;
        GameState.catheterLight.color.setHex(0xffaa00);
    }

    updateAblationUI(GameState.currentAI, forceFinal);

    // Check for target hit and lesion creation
    const target = getNextTarget();
    if (target && GameState.currentAI >= 350) {
        const hitResult = checkTargetHit(catheterPos, target, GameState.currentAI);
        if (hitResult.hit) {
            createLesionAtTarget(catheterPos, hitResult);
        }
    }
}

function createLesionAtTarget(position, hitResult) {
    // Create visual lesion
    createLesion(scene, position, hitResult.quality);

    // Score calculation
    let baseScore = hitResult.quality === 'excellent' ? 150 :
        hitResult.quality === 'good' ? 100 :
            hitResult.quality === 'fair' ? 50 : 25;

    // Time bonus (faster = more points)
    const timeBonus = Math.max(0, 50 - (Date.now() - ablationStartTime) / 1000 * 2);

    // Combo multiplier
    const comboMultiplier = updateCombo(hitResult.quality !== 'poor');

    const totalScore = Math.round((baseScore + timeBonus) * comboMultiplier);
    addScore(totalScore);

    // Show feedback
    showFeedback(position, hitResult.quality, totalScore, camera, renderer);

    // Update lesion stats
    updateLesionStats(hitResult.quality);

    // Achievements
    if (hitResult.quality === 'excellent') {
        unlockAchievement('first-lesion');
    }

    // Update UI
    updateScoreUI();
    updateLesionStatsUI();

    // Reset ablation timer for next lesion
    ablationStartTime = Date.now();
}

function handleAblationEnd() {
    // Reset catheter visual
    if (catheter.tip) {
        catheter.tip.material.emissive.setHex(0x000000);
        catheter.tip.material.emissiveIntensity = 0;
    }

    if (GameState.catheterLight) {
        GameState.catheterLight.intensity = 0.5;
        GameState.catheterLight.color.setHex(0x00f2ff);
    }

    // If we didn't complete a good lesion, reset combo
    if (GameState.currentAI < 350) {
        resetCombo();
    }
}

function calculateForce(catheterPos) {
    // Force based on distance to atrial wall
    const distToCenter = catheterPos.length();
    const wallRadius = DIFFICULTIES[GameState.difficulty].laRadius - 0.3;
    const penetration = Math.max(0, distToCenter - wallRadius);
    return Math.min(50, penetration * 100 + Math.random() * 3 + 5);
}

function calculateStability(respOffset, catheterPos) {
    // Stability affected by respiratory motion and catheter movement
    const respPenalty = Math.abs(respOffset.y) * 10;
    const movementPenalty = GameState.catheterVelocity ? GameState.catheterVelocity * 5 : 0;

    const stability = Math.max(0, Math.min(100, 100 - respPenalty - movementPenalty));
    GameState.currentStability = stability;
    return stability / 100;
}

// ============================================
// UI Update Functions
// ============================================

function updateTimerDisplay() {
    const elapsed = Date.now() - gameStartTime;
    const minutes = Math.floor(elapsed / 60000);
    const seconds = Math.floor((elapsed % 60000) / 1000);
    const timerEl = document.getElementById('timer');
    if (timerEl) {
        timerEl.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
}

function updateScoreUI() {
    const scoreEl = document.getElementById('score');
    if (scoreEl) {
        scoreEl.textContent = getScore().toLocaleString();
        scoreEl.style.transform = 'scale(1.1)';
        setTimeout(() => scoreEl.style.transform = 'scale(1)', 100);
    }

    // Update combo display
    const comboPanel = document.getElementById('combo-panel');
    const comboEl = document.getElementById('combo');
    if (GameState.combo > 1) {
        comboPanel?.classList.add('active');
        if (comboEl) comboEl.textContent = `×${GameState.combo}`;
    } else {
        comboPanel?.classList.remove('active');
    }
}

function updateAblationUI(ai, force) {
    const aiEl = document.getElementById('ai-value');
    const aiFill = document.getElementById('ai-fill');
    const forceEl = document.getElementById('force-value');
    const forceBar = document.getElementById('force-bar');

    if (aiEl) {
        aiEl.textContent = Math.round(ai);
        aiEl.style.color = ai >= 400 && ai <= 500 ? 'var(--success)' :
            ai > 500 ? 'var(--danger)' : 'var(--primary)';
    }

    if (aiFill) {
        const percentage = Math.min(100, (ai / 600) * 100);
        aiFill.style.width = `${percentage}%`;
        aiFill.className = 'ai-fill' + (ai >= 400 && ai <= 500 ? ' optimal' : ai > 550 ? ' danger' : '');
    }

    if (forceEl) {
        forceEl.textContent = Math.round(force);
    }

    if (forceBar) {
        const forcePercent = Math.min(100, (force / 50) * 100);
        forceBar.style.width = `${forcePercent}%`;
        forceBar.className = 'force-bar' + (force < 10 ? ' low' : force <= 30 ? ' optimal' : ' high');
    }
}

function updateStabilityUI(stability) {
    const indicator = document.getElementById('stability-indicator');
    const text = document.getElementById('stability-text');
    const value = document.getElementById('stability-value');

    const stabilityPercent = Math.round(stability * 100);

    if (value) value.textContent = `${stabilityPercent}%`;

    if (indicator && text) {
        if (stabilityPercent >= 80) {
            indicator.className = 'stability-indicator stable';
            text.textContent = 'STABLE';
        } else if (stabilityPercent >= 50) {
            indicator.className = 'stability-indicator unstable';
            text.textContent = 'UNSTABLE';
        } else {
            indicator.className = 'stability-indicator critical';
            text.textContent = 'CRITICAL';
        }
    }
}

function updateRespiratoryUI(offset) {
    const pathEl = document.getElementById('resp-path');
    const markerEl = document.getElementById('resp-marker');
    const statusEl = document.getElementById('resp-status');

    if (!pathEl || !markerEl) return;

    // Draw sine wave
    const now = Date.now();
    const respRate = DIFFICULTIES[GameState.difficulty].respRate;
    const phase = (now / 1000) * respRate * Math.PI * 2;

    let pathData = '';
    for (let i = 0; i <= 120; i++) {
        const x = i;
        const localPhase = phase - (i / 120) * Math.PI * 2;
        const y = 15 + Math.sin(localPhase) * 10;
        pathData += (i === 0 ? 'M' : 'L') + `${x},${y}`;
    }
    pathEl.setAttribute('d', pathData);

    // Position marker
    const currentY = 15 + Math.sin(phase) * 10;
    markerEl.setAttribute('cx', '60');
    markerEl.setAttribute('cy', currentY.toString());

    // Update status text
    if (statusEl) {
        const isInspiring = Math.cos(phase) < 0;
        statusEl.textContent = isInspiring ? 'INSPIRATION' : 'EXPIRATION';
        statusEl.className = 'resp-status' + (isInspiring ? ' inspiration' : '');
    }
}

function updateSafetyUI(safetyResult) {
    const panel = document.getElementById('safety-panel');
    const status = document.getElementById('safety-status');
    const warning = document.getElementById('warning');
    const warningText = document.getElementById('warning-text');
    const esoIndicator = document.getElementById('eso-indicator');

    if (panel && status) {
        panel.className = 'glass-panel safety-panel' +
            (safetyResult.danger ? ' danger' : safetyResult.warning ? ' warning' : '');
        status.textContent = safetyResult.message;
        status.className = 'safety-status ' +
            (safetyResult.danger ? 'danger' : safetyResult.warning ? 'warning' : 'safe');
    }

    if (warning && warningText) {
        if (safetyResult.danger) {
            warning.classList.add('active');
            warningText.textContent = safetyResult.message;
        } else {
            warning.classList.remove('active');
        }
    }

    if (esoIndicator) {
        esoIndicator.classList.toggle('warning', safetyResult.esophagealWarning);
    }
}

function updateEsophagealTempUI() {
    const tempEl = document.getElementById('eso-temp');
    const tempFill = document.getElementById('temp-fill');

    const temp = GameState.esophagealTemp || 36.5;

    if (tempEl) {
        tempEl.textContent = `${temp.toFixed(1)}°C`;
        tempEl.style.color = temp > 39 ? 'var(--danger)' : temp > 38 ? 'var(--warning)' : 'var(--primary)';
    }

    if (tempFill) {
        // Scale: 36°C = 0%, 42°C = 100%
        const percentage = Math.max(0, Math.min(100, ((temp - 36) / 6) * 100));
        tempFill.style.width = `${percentage}%`;
    }
}

function updateProgressUI(progress) {
    const fill = document.getElementById('progress-fill');
    const text = document.getElementById('progress-text');

    if (fill) {
        const percentage = progress.total > 0 ? (progress.completed / progress.total) * 100 : 0;
        fill.style.width = `${percentage}%`;
    }

    if (text) {
        text.textContent = `${progress.completed} / ${progress.total} points`;
    }

    // Update target display
    const targetEl = document.getElementById('current-target');
    const distanceEl = document.getElementById('target-distance');

    if (targetEl && progress.currentTarget) {
        targetEl.textContent = progress.currentTarget.name;
    }

    if (distanceEl && progress.distance !== undefined) {
        document.querySelector('.distance-value').textContent = `${progress.distance.toFixed(1)}mm`;
    }
}

function updateLesionStatsUI() {
    const stats = GameState.lesionStats || { excellent: 0, good: 0, fair: 0, poor: 0 };

    document.getElementById('lesion-excellent').textContent = stats.excellent;
    document.getElementById('lesion-good').textContent = stats.good;
    document.getElementById('lesion-fair').textContent = stats.fair;
    document.getElementById('lesion-poor').textContent = stats.poor;

    // Contiguity (simplified - based on consecutive good lesions)
    const contiguity = Math.max(0, 100 - stats.poor * 10);
    document.getElementById('contiguity-fill').style.width = `${contiguity}%`;
    document.getElementById('contiguity-value').textContent = `${contiguity}%`;
}

// ============================================
// Game State Functions
// ============================================

function togglePause() {
    if (isGameOver) return;

    isPaused = !isPaused;
    const overlay = document.getElementById('pause-overlay');
    if (overlay) {
        overlay.classList.toggle('active', isPaused);
    }
}

function triggerGameOver(reason) {
    isGameOver = true;
    cancelAnimationFrame(animationId);

    // Update game over screen
    document.getElementById('final-score').textContent = getScore().toLocaleString();
    document.getElementById('final-time').textContent = document.getElementById('timer').textContent;
    document.getElementById('final-lesions').textContent = getTotalLesions();
    document.getElementById('final-isolation').textContent = `${Math.round(getTargetProgress().completed / getTargetProgress().total * 100)}%`;

    if (reason === 'steam-pop') {
        document.getElementById('gameover-icon').textContent = '💥';
        document.getElementById('gameover-title').textContent = 'STEAM POP';
        document.getElementById('gameover-subtitle').textContent = 'Procedural complication - Patient safety compromised';
    }

    showScreen('gameover');
}

function triggerSuccess() {
    isGameOver = true;
    cancelAnimationFrame(animationId);

    const score = getScore();
    const time = document.getElementById('timer').textContent;
    const lesionStats = GameState.lesionStats;
    const excellentPercent = lesionStats.excellent / getTotalLesions() * 100;

    // Calculate grade
    let grade = 'C';
    let gradeLabel = 'Needs Improvement';

    if (excellentPercent >= 80 && GameState.safetyScore >= 90) {
        grade = 'A+';
        gradeLabel = 'Exceptional Performance';
    } else if (excellentPercent >= 60 && GameState.safetyScore >= 80) {
        grade = 'A';
        gradeLabel = 'Excellent Performance';
    } else if (excellentPercent >= 40 && GameState.safetyScore >= 70) {
        grade = 'B';
        gradeLabel = 'Good Performance';
    }

    document.getElementById('grade').textContent = grade;
    document.getElementById('grade-label').textContent = gradeLabel;
    document.getElementById('success-score').textContent = score.toLocaleString();
    document.getElementById('success-time').textContent = time;
    document.getElementById('success-quality').textContent = `${Math.round(excellentPercent)}%`;
    document.getElementById('success-safety').textContent = `${GameState.safetyScore}%`;

    unlockAchievement('full-isolation');

    showScreen('success');
}

function getTotalLesions() {
    const stats = GameState.lesionStats || { excellent: 0, good: 0, fair: 0, poor: 0 };
    return stats.excellent + stats.good + stats.fair + stats.poor;
}

function onWindowResize() {
    if (!camera || !renderer) return;

    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

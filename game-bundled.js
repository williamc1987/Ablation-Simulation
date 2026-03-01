// ============================================
// PVI Ablation Simulator - Bundled Game
// ============================================

// Configuration
const DIFFICULTIES = {
    fellow: {
        name: 'Fellow',
        respRate: 0.15,
        respAmplitude: 0.1,
        laRadius: 2.5,
        rfPower: 35,
        targetCount: 28,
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

// Game State
const GameState = {
    difficulty: 'attending',
    score: 0,
    combo: 1,
    maxCombo: 1,
    startTime: 0,
    elapsedTime: 0,
    currentAI: 0,
    currentForce: 0,
    currentStability: 100,
    esophagealTemp: 36.5,
    safetyScore: 100,
    warningCount: 0,
    lesionStats: { excellent: 0, good: 0, fair: 0, poor: 0 },
    unlockedAchievements: new Set(),
    catheterLight: null,
    catheterVelocity: 0,
    currentRFPower: 35  // Adjustable RF power (35-90W)
};

// Three.js variables
let scene, camera, renderer;
let catheter, leftAtrium, esophagusMesh;
let targetPoints = [];
let currentTargetIndex = 0;
let completedCount = 0;

// Game control
let rfActive = false;
let ablationStartTime = 0;
let gameStartTime = 0;
let isPaused = false;
let isGameOver = false;
let animationId = null;

// Mouse tracking
let mouseX = 0;
let mouseY = 0;
let lastCatheterPos = { x: 0, y: 0, z: 0 };

// Signal data
let impData = new Array(60).fill(120);
let egmData = new Array(120).fill(0);
let egmPhase = 0;
let dangerCounter = 0;
let esophagealHeatAccumulator = 0;

// DOM Elements
const screens = {
    start: document.getElementById('start-screen'),
    game: document.getElementById('game-screen'),
    gameover: document.getElementById('gameover-screen'),
    success: document.getElementById('success-screen')
};

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', init);

function init() {
    setupStartScreen();
    setupEventListeners();
}

function setupStartScreen() {
    const diffBtns = document.querySelectorAll('.diff-btn');
    diffBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            diffBtns.forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            GameState.difficulty = btn.dataset.difficulty;
            updatePatientProfile(btn.dataset.difficulty);
        });
    });

    document.getElementById('start-btn')?.addEventListener('click', startGame);
    document.getElementById('retry-btn')?.addEventListener('click', () => showScreen('start'));
    document.getElementById('menu-btn')?.addEventListener('click', () => showScreen('start'));
    document.getElementById('replay-btn')?.addEventListener('click', () => showScreen('start'));
    document.getElementById('resume-btn')?.addEventListener('click', togglePause);

    document.getElementById('next-level-btn')?.addEventListener('click', () => {
        const difficulties = ['fellow', 'attending', 'expert'];
        const currentIdx = difficulties.indexOf(GameState.difficulty);
        if (currentIdx < difficulties.length - 1) {
            GameState.difficulty = difficulties[currentIdx + 1];
        }
        showScreen('start');
    });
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
    window.addEventListener('mousemove', e => {
        mouseX = (e.clientX / window.innerWidth) * 2 - 1;
        mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
    });

    window.addEventListener('mousedown', () => {
        if (!isPaused && !isGameOver && screens.game.classList.contains('active')) {
            rfActive = true;
            ablationStartTime = Date.now();
        }
    });

    window.addEventListener('mouseup', () => {
        if (rfActive) handleAblationEnd();
        rfActive = false;
    });

    window.addEventListener('keydown', (e) => {
        if (e.code === 'Space' && screens.game.classList.contains('active')) {
            e.preventDefault();
            togglePause();
        }
    });

    window.addEventListener('resize', onWindowResize);

    // Power control buttons
    document.getElementById('power-up')?.addEventListener('click', () => {
        if (GameState.currentRFPower < 90) {
            GameState.currentRFPower += 5;
            updatePowerUI();
        }
    });

    document.getElementById('power-down')?.addEventListener('click', () => {
        if (GameState.currentRFPower > 35) {
            GameState.currentRFPower -= 5;
            updatePowerUI();
        }
    });
}

function updatePowerUI() {
    const powerValue = document.getElementById('power-value');
    const powerUpBtn = document.getElementById('power-up');
    const powerDownBtn = document.getElementById('power-down');
    const powerWarning = document.getElementById('power-warning');
    const powerRange = document.getElementById('power-range');

    if (powerValue) {
        powerValue.textContent = GameState.currentRFPower;

        // Color coding by power level
        if (GameState.currentRFPower >= 70) {
            powerValue.style.color = '#ffdd00'; // Warning yellow
        } else if (GameState.currentRFPower >= 80) {
            powerValue.style.color = '#ff4d4d'; // Danger red
        } else {
            powerValue.style.color = '#00f2ff'; // Primary cyan
        }
    }

    // Button states
    if (powerUpBtn) powerUpBtn.disabled = GameState.currentRFPower >= 90;
    if (powerDownBtn) powerDownBtn.disabled = GameState.currentRFPower <= 35;

    // Warning visibility
    if (powerWarning && powerRange) {
        if (GameState.currentRFPower >= 70) {
            powerWarning.style.display = 'inline';
            powerRange.style.display = 'none';
        } else {
            powerWarning.style.display = 'none';
            powerRange.style.display = 'inline';
        }
    }
}

function showScreen(screenName) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    screens[screenName].classList.add('active');
}

function startGame() {
    // Reset game state
    GameState.score = 0;
    GameState.combo = 1;
    GameState.lesionStats = { excellent: 0, good: 0, fair: 0, poor: 0 };
    GameState.esophagealTemp = 36.5;
    GameState.safetyScore = 100;
    GameState.warningCount = 0;
    GameState.unlockedAchievements = new Set();
    targetPoints = [];
    currentTargetIndex = 0;
    completedCount = 0;
    dangerCounter = 0;
    esophagealHeatAccumulator = 0;
    impData = new Array(60).fill(120);
    egmData = new Array(120).fill(0);

    showScreen('game');
    initThreeJS();
    gameStartTime = Date.now();
    isGameOver = false;
    isPaused = false;

    //Initialize Beat Saber FPS mode after scene is ready
    setTimeout(() => {
        if (typeof initBeatSaberMode === 'function') {
            initBeatSaberMode();
        }
    }, 100);

    animate();
}

function initThreeJS() {
    const container = document.getElementById('canvas-container');
    while (container.firstChild) container.removeChild(container.firstChild);

    const config = DIFFICULTIES[GameState.difficulty];

    // Scene
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050a0f);
    scene.fog = new THREE.Fog(0x050a0f, 8, 25);

    // Camera
    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 1.5, 6);
    camera.lookAt(0, 0, 0);

    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Lighting
    const ambient = new THREE.AmbientLight(0x404080, 0.5);
    scene.add(ambient);

    const mainLight = new THREE.DirectionalLight(0xffffff, 0.8);
    mainLight.position.set(5, 10, 5);
    scene.add(mainLight);

    const rimLight1 = new THREE.PointLight(0x00f2ff, 0.4, 12);
    rimLight1.position.set(-5, 3, -3);
    scene.add(rimLight1);

    const rimLight2 = new THREE.PointLight(0x7b61ff, 0.3, 12);
    rimLight2.position.set(5, -2, 3);
    scene.add(rimLight2);

    GameState.catheterLight = new THREE.PointLight(0x00f2ff, 0.5, 3);
    scene.add(GameState.catheterLight);

    // Create anatomy
    createAnatomy(config);

    // Create catheter
    createCatheter();

    // Create target points
    createTargetPoints(config);
}

function createAnatomy(config) {
    // Left Atrium shell
    const laGeometry = new THREE.SphereGeometry(config.laRadius, 64, 64);
    const laMaterial = new THREE.MeshPhongMaterial({
        color: 0x1a2a4a,
        transparent: true,
        opacity: 0.15,
        side: THREE.BackSide,
        shininess: 80
    });
    leftAtrium = new THREE.Mesh(laGeometry, laMaterial);
    scene.add(leftAtrium);

    // Wireframe
    const wireframeMaterial = new THREE.MeshBasicMaterial({
        color: 0x2a4a6a,
        wireframe: true,
        transparent: true,
        opacity: 0.08
    });
    const wireframe = new THREE.Mesh(laGeometry.clone(), wireframeMaterial);
    scene.add(wireframe);

    // PV ostia
    const pvConfigs = [
        { x: -1.2, y: 0.8, z: -0.5, radius: 0.55, color: 0x00ff88 },
        { x: -1.0, y: -0.6, z: -0.3, radius: 0.45, color: 0x00ff88 },
        { x: 1.2, y: 0.8, z: -0.5, radius: 0.55, color: 0x00ccff },
        { x: 1.0, y: -0.6, z: -0.3, radius: 0.45, color: 0x00ccff }
    ];

    pvConfigs.forEach(pv => {
        const ostiumGeom = new THREE.CircleGeometry(pv.radius, 32);
        const ostiumMat = new THREE.MeshBasicMaterial({
            color: 0x0a1525,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9
        });
        const ostium = new THREE.Mesh(ostiumGeom, ostiumMat);
        ostium.position.set(pv.x * config.laRadius * 0.65, pv.y * config.laRadius * 0.55, pv.z);
        ostium.lookAt(0, 0, 0);
        scene.add(ostium);

        // Glowing ring around ostium
        const ringGeom = new THREE.TorusGeometry(pv.radius + 0.05, 0.02, 8, 32);
        const ringMat = new THREE.MeshBasicMaterial({
            color: pv.color,
            transparent: true,
            opacity: 0.4
        });
        const ring = new THREE.Mesh(ringGeom, ringMat);
        ring.position.copy(ostium.position);
        ring.lookAt(0, 0, 0);
        scene.add(ring);
    });

    // Esophagus
    const esoRadius = GameState.difficulty === 'expert' ? 0.45 : 0.35;
    const esoGeom = new THREE.CylinderGeometry(esoRadius, esoRadius, 6, 32);
    const esoMat = new THREE.MeshPhongMaterial({
        color: 0xff3333,
        transparent: true,
        opacity: 0.25,
        emissive: 0x330000,
        emissiveIntensity: 0.5
    });
    esophagusMesh = new THREE.Mesh(esoGeom, esoMat);
    const esoX = GameState.difficulty === 'expert' ? -0.3 : -0.2;
    esophagusMesh.position.set(esoX * config.laRadius, 0, -config.laRadius * 0.85);
    scene.add(esophagusMesh);

    // Danger rings around esophagus
    for (let i = -2; i <= 2; i++) {
        const ringGeom = new THREE.TorusGeometry(esoRadius + 0.15, 0.02, 8, 32);
        const ringMat = new THREE.MeshBasicMaterial({
            color: 0xff4444,
            transparent: true,
            opacity: 0.3
        });
        const ring = new THREE.Mesh(ringGeom, ringMat);
        ring.position.copy(esophagusMesh.position);
        ring.position.y += i * 0.5;
        ring.rotation.x = Math.PI / 2;
        scene.add(ring);
    }
}

function createCatheter() {
    catheter = new THREE.Group();

    // Tip
    const tipGeom = new THREE.SphereGeometry(0.12, 32, 32);
    const tipMat = new THREE.MeshPhongMaterial({
        color: 0xcccccc,
        specular: 0xffffff,
        shininess: 120,
        emissive: 0x000000
    });
    const tip = new THREE.Mesh(tipGeom, tipMat);
    catheter.add(tip);
    catheter.tip = tip;

    // Electrode bands
    for (let i = 1; i <= 3; i++) {
        const bandGeom = new THREE.TorusGeometry(0.08, 0.015, 8, 16);
        const bandMat = new THREE.MeshPhongMaterial({ color: 0xaaaaaa, specular: 0xffffff, shininess: 80 });
        const band = new THREE.Mesh(bandGeom, bandMat);
        band.position.z = i * 0.15;
        band.rotation.x = Math.PI / 2;
        catheter.add(band);
    }

    // Shaft
    const shaftGeom = new THREE.CylinderGeometry(0.05, 0.06, 2, 16);
    const shaftMat = new THREE.MeshPhongMaterial({ color: 0x222222, specular: 0x444444, shininess: 30 });
    const shaft = new THREE.Mesh(shaftGeom, shaftMat);
    shaft.position.z = 1.2;
    shaft.rotation.x = Math.PI / 2;
    catheter.add(shaft);

    // Force sensor ring
    const sensorGeom = new THREE.TorusGeometry(0.13, 0.01, 8, 32);
    const sensorMat = new THREE.MeshBasicMaterial({ color: 0x00ff88, transparent: true, opacity: 0.6 });
    const sensor = new THREE.Mesh(sensorGeom, sensorMat);
    sensor.rotation.y = Math.PI / 2;
    catheter.add(sensor);
    catheter.sensor = sensor;

    scene.add(catheter);
}

function createTargetPoints(config) {
    const targetGroup = new THREE.Group();

    // Left PVs WACA line
    const leftTargets = generateWACALine(
        { x: -1.0, y: 0.1, z: -0.3 },
        config.laRadius * 0.5,
        Math.floor(config.targetCount / 2),
        'Left PVs'
    );

    // Right PVs WACA line
    const rightTargets = generateWACALine(
        { x: 1.0, y: 0.1, z: -0.3 },
        config.laRadius * 0.5,
        Math.ceil(config.targetCount / 2),
        'Right PVs'
    );

    targetPoints = [...leftTargets, ...rightTargets];

    // Create visual markers
    targetPoints.forEach((target, index) => {
        // Target ring
        const ringGeom = new THREE.TorusGeometry(0.15, 0.02, 8, 32);
        const ringMat = new THREE.MeshBasicMaterial({
            color: target.region === 'Left PVs' ? 0x00ff88 : 0x00ccff,
            transparent: true,
            opacity: 0.6
        });
        const ring = new THREE.Mesh(ringGeom, ringMat);
        ring.position.copy(target.position);
        ring.lookAt(0, 0, 5);
        targetGroup.add(ring);
        target.marker = ring;

        // Center dot
        const dotGeom = new THREE.SphereGeometry(0.04, 12, 12);
        const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 });
        const dot = new THREE.Mesh(dotGeom, dotMat);
        dot.position.copy(target.position);
        targetGroup.add(dot);
        target.dot = dot;
    });

    scene.add(targetGroup);

    // WACA guide rings
    const leftRingGeom = new THREE.TorusGeometry(config.laRadius * 0.5, 0.03, 16, 64);
    const leftRingMat = new THREE.MeshBasicMaterial({ color: 0x00ff88, transparent: true, opacity: 0.2 });
    const leftRing = new THREE.Mesh(leftRingGeom, leftRingMat);
    leftRing.position.set(-1.0 * config.laRadius * 0.35, 0.1, -0.3);
    leftRing.scale.set(0.75, 1.1, 1);
    scene.add(leftRing);

    const rightRing = new THREE.Mesh(leftRingGeom.clone(), new THREE.MeshBasicMaterial({ color: 0x00ccff, transparent: true, opacity: 0.2 }));
    rightRing.position.set(1.0 * config.laRadius * 0.35, 0.1, -0.3);
    rightRing.scale.set(0.75, 1.1, 1);
    scene.add(rightRing);
}

function generateWACALine(center, radius, pointCount, regionName) {
    const targets = [];
    for (let i = 0; i < pointCount; i++) {
        const angle = (i / pointCount) * Math.PI * 2;
        const x = center.x + Math.cos(angle) * radius * 0.75;
        const y = center.y + Math.sin(angle) * radius * 1.1;
        const z = center.z + Math.sin(angle * 2) * 0.08;

        targets.push({
            id: `${regionName}-${i}`,
            name: `${regionName} - Point ${i + 1}/${pointCount}`,
            position: new THREE.Vector3(x, y, z),
            region: regionName,
            completed: false,
            quality: null
        });
    }
    return targets;
}

function animate() {
    if (isGameOver) return;
    animationId = requestAnimationFrame(animate);

    if (isPaused) {
        renderer.render(scene, camera);
        return;
    }

    const now = Date.now();
    const config = DIFFICULTIES[GameState.difficulty];
    const deltaTime = 1 / 60; // Frame time approximation

    // === BEAT SABER MODE CHECK ===
    if (typeof BeatSaberMode !== 'undefined' && BeatSaberMode.isActive) {
        updateBeatSaberMode(deltaTime);
        renderer.render(scene, camera);
        return;
    }
    // === END BEAT SABER MODE ===

    // Update timer
    const elapsed = now - gameStartTime;
    updateTimerDisplay(elapsed);

    // Respiratory motion
    const respPhase = (now / 1000) * config.respRate * Math.PI * 2;
    const respOffset = {
        x: Math.sin(respPhase * 0.5) * config.respAmplitude * 0.2,
        y: Math.sin(respPhase) * config.respAmplitude,
        z: Math.cos(respPhase) * config.respAmplitude * 0.3
    };
    updateRespiratoryUI(respPhase);

    // Update catheter
    updateCatheter(respOffset, config);
    const catheterPos = catheter.position.clone();

    // Update catheter light
    if (GameState.catheterLight) {
        GameState.catheterLight.position.copy(catheterPos);
    }

    // Update map indicator
    updateMapIndicator(catheterPos, config);

    // Calculate stability
    const stability = calculateStability(respOffset);
    updateStabilityUI(stability);

    // Handle ablation
    if (rfActive) {
        handleActiveAblation(now, catheterPos, stability, config);
    } else {
        GameState.currentAI = 0;
        updateAblationUI(0, 0);
        catheter.tip.material.emissive.setHex(0x000000);
        if (GameState.catheterLight) {
            GameState.catheterLight.intensity = 0.5;
            GameState.catheterLight.color.setHex(0x00f2ff);
        }
        coolEsophagus();
    }

    // Safety checks
    const safetyResult = checkSafety(catheterPos, config);
    updateSafetyUI(safetyResult);

    if (safetyResult.steamPop) {
        triggerGameOver('steam-pop');
        return;
    }

    // Update signals
    updateSignalGraphs(config);

    // Update esophageal temp display
    updateEsophagealTempUI();

    // Check progress
    const progress = getTargetProgress();
    updateProgressUI(progress);

    if (progress.completed === progress.total && progress.total > 0) {
        triggerSuccess();
        return;
    }

    renderer.render(scene, camera);
}

function updateCatheter(respOffset, config) {
    const targetX = mouseX * 3.5 + respOffset.x;
    const targetY = mouseY * 2.5 + respOffset.y;
    const targetZ = respOffset.z;

    const smoothing = 0.08 * config.stabilityMultiplier;

    catheter.position.x += (targetX - catheter.position.x) * smoothing;
    catheter.position.y += (targetY - catheter.position.y) * smoothing;
    catheter.position.z += (targetZ - catheter.position.z) * smoothing * 0.5;

    // Constrain to LA
    const distFromCenter = catheter.position.length();
    if (distFromCenter > config.laRadius - 0.2) {
        const normal = catheter.position.clone().normalize();
        catheter.position.copy(normal.multiplyScalar(config.laRadius - 0.2));
    }

    // Calculate velocity
    const dx = catheter.position.x - lastCatheterPos.x;
    const dy = catheter.position.y - lastCatheterPos.y;
    const dz = catheter.position.z - lastCatheterPos.z;
    GameState.catheterVelocity = Math.sqrt(dx * dx + dy * dy + dz * dz) * 60;

    lastCatheterPos.x = catheter.position.x;
    lastCatheterPos.y = catheter.position.y;
    lastCatheterPos.z = catheter.position.z;

    // Rotation
    catheter.rotation.y = (targetX - catheter.position.x) * 0.15;
    catheter.rotation.x = -(targetY - catheter.position.y) * 0.15;

    // Update force sensor color
    if (catheter.sensor) {
        const force = GameState.currentForce || 0;
        if (force >= 10 && force <= 30) {
            catheter.sensor.material.color.setHex(0x00ff88);
        } else if (force > 30) {
            catheter.sensor.material.color.setHex(0xff4444);
        } else {
            catheter.sensor.material.color.setHex(0xffdd00);
        }
        catheter.sensor.material.opacity = Math.min(0.8, force / 50);
    }
}

function handleActiveAblation(now, catheterPos, stability, config) {
    const durationSec = (now - ablationStartTime) / 1000;

    // Calculate force
    const distToCenter = catheterPos.length();
    const wallRadius = config.laRadius - 0.3;
    const penetration = Math.max(0, distToCenter - wallRadius);
    const forceBase = Math.min(50, penetration * 100 + Math.random() * 3 + 5);
    const forceFinal = forceBase * (0.5 + stability * 0.5);
    GameState.currentForce = forceFinal;

    // Calculate AI using current RF power (35-90W)
    const power = GameState.currentRFPower;
    GameState.currentAI = 50 * Math.pow(power, 0.5) * Math.pow((forceFinal + 5) / 25, 0.5) * Math.pow(durationSec, 0.4);

    // Visual feedback - more intense at higher power
    const powerIntensity = Math.min(1, power / 60); // Normalize 35-90W to ~0.58-1.5
    catheter.tip.material.emissive.setHex(power > 60 ? 0xff5500 : 0xffaa00); // Orange-red at high power
    catheter.tip.material.emissiveIntensity = (0.5 + Math.sin(now * 0.01) * 0.2) * powerIntensity;

    if (GameState.catheterLight) {
        GameState.catheterLight.intensity = 1.5 * powerIntensity;
        GameState.catheterLight.color.setHex(power > 60 ? 0xff5500 : 0xffaa00);
    }

    updateAblationUI(GameState.currentAI, forceFinal);

    // Check for esophageal heating - accelerated at higher power
    if (esophagusMesh) {
        const esoPos = esophagusMesh.position;
        const dx = catheterPos.x - esoPos.x;
        const dz = catheterPos.z - esoPos.z;
        const distToEso = Math.sqrt(dx * dx + dz * dz);
        updateEsophagealTemp(distToEso, config, power);
    }

    // Check target hit
    const target = getNextTarget();
    if (target && GameState.currentAI >= 350) {
        const hitResult = checkTargetHit(catheterPos, target);
        if (hitResult.hit) {
            createLesionAtTarget(catheterPos, hitResult, now);
        }
    }
}

function checkTargetHit(catheterPos, target) {
    if (!target || target.completed) return { hit: false };

    const distance = catheterPos.distanceTo(target.position);
    const hitRadius = 0.25;

    if (distance <= hitRadius && GameState.currentAI >= 350) {
        let quality;
        if (GameState.currentAI >= 450 && GameState.currentAI <= 500) {
            quality = 'excellent';
        } else if (GameState.currentAI >= 400 && GameState.currentAI < 450) {
            quality = 'good';
        } else if (GameState.currentAI >= 350 && GameState.currentAI < 400) {
            quality = 'fair';
        } else {
            quality = 'poor';
        }

        target.completed = true;
        target.quality = quality;
        completedCount++;

        // Update marker
        const colors = { excellent: 0x00ff88, good: 0x66dd66, fair: 0xffdd00, poor: 0xff4444 };
        if (target.marker) {
            target.marker.material.color.setHex(colors[quality]);
            target.marker.material.opacity = 1;
            target.marker.scale.setScalar(0.7);
        }
        if (target.dot) {
            target.dot.material.color.setHex(colors[quality]);
            target.dot.material.opacity = 1;
        }

        currentTargetIndex++;

        return { hit: true, quality, distance };
    }

    return { hit: false, distance };
}

function createLesionAtTarget(position, hitResult, now) {
    // Create visual lesion as semi-transparent ball when reaching target AI
    const colors = {
        excellent: { base: 0x00ff88, emissive: 0x00aa44 },
        good: { base: 0x66dd66, emissive: 0x44aa44 },
        fair: { base: 0xffdd00, emissive: 0xaa8800 },
        poor: { base: 0xff4444, emissive: 0xaa2222 }
    };

    const colorConfig = colors[hitResult.quality];
    const geom = new THREE.SphereGeometry(0.12 + Math.random() * 0.03, 24, 24);
    const mat = new THREE.MeshStandardMaterial({
        color: colorConfig.base,
        emissive: colorConfig.emissive,
        emissiveIntensity: 0.6,
        roughness: 0.4,
        metalness: 0.1,
        transparent: true,
        opacity: 0.7  // Semi-transparent as requested
    });

    const lesion = new THREE.Mesh(geom, mat);
    lesion.position.copy(position);
    lesion.position.x += (Math.random() - 0.5) * 0.03;
    lesion.position.y += (Math.random() - 0.5) * 0.03;
    lesion.scale.z = 0.7;
    scene.add(lesion);

    // Add a brief flash effect when lesion is created
    const flashGeom = new THREE.SphereGeometry(0.25, 16, 16);
    const flashMat = new THREE.MeshBasicMaterial({
        color: 0xff4444,
        transparent: true,
        opacity: 0.6
    });
    const flash = new THREE.Mesh(flashGeom, flashMat);
    flash.position.copy(lesion.position);
    scene.add(flash);

    // Animate flash fade out
    let flashOpacity = 0.6;
    const fadeFlash = () => {
        flashOpacity -= 0.05;
        if (flashOpacity <= 0) {
            scene.remove(flash);
            return;
        }
        flashMat.opacity = flashOpacity;
        flash.scale.multiplyScalar(1.08);
        requestAnimationFrame(fadeFlash);
    };
    fadeFlash();

    // Update stats
    GameState.lesionStats[hitResult.quality]++;

    // Calculate score
    let baseScore = hitResult.quality === 'excellent' ? 150 :
        hitResult.quality === 'good' ? 100 :
            hitResult.quality === 'fair' ? 50 : 25;

    const timeBonus = Math.max(0, 50 - (now - ablationStartTime) / 1000 * 2);

    if (hitResult.quality !== 'poor') {
        GameState.combo++;
        GameState.maxCombo = Math.max(GameState.maxCombo, GameState.combo);
    } else {
        GameState.combo = 1;
    }

    const totalScore = Math.round((baseScore + timeBonus) * GameState.combo);
    GameState.score += totalScore;

    // Show feedback
    showFeedback(position, hitResult.quality, totalScore);

    // Update UI
    updateScoreUI();
    updateLesionStatsUI();

    // Check achievements
    if (GameState.lesionStats.excellent + GameState.lesionStats.good + GameState.lesionStats.fair + GameState.lesionStats.poor === 1) {
        unlockAchievement('first-lesion');
    }
    if (GameState.lesionStats.excellent >= 10) {
        unlockAchievement('perfect-ten');
    }

    // Reset for next lesion
    ablationStartTime = now;
}

function showFeedback(worldPos, quality, score) {
    const container = document.getElementById('feedback-container');
    if (!container) return;

    const vector = worldPos.clone();
    vector.project(camera);

    const x = (vector.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-vector.y * 0.5 + 0.5) * window.innerHeight;

    const popup = document.createElement('div');
    popup.className = `feedback-popup ${quality}`;
    popup.style.left = `${x}px`;
    popup.style.top = `${y}px`;

    const labels = { excellent: '⭐ EXCELLENT', good: '✓ GOOD', fair: '○ FAIR', poor: '✗ POOR' };
    popup.innerHTML = `${labels[quality]}<br>+${score}`;

    container.appendChild(popup);
    setTimeout(() => popup.remove(), 1000);
}

function handleAblationEnd() {
    catheter.tip.material.emissive.setHex(0x000000);
    if (GameState.catheterLight) {
        GameState.catheterLight.intensity = 0.5;
        GameState.catheterLight.color.setHex(0x00f2ff);
    }
    if (GameState.currentAI < 350) {
        GameState.combo = 1;
    }
}

function getNextTarget() {
    for (let i = 0; i < targetPoints.length; i++) {
        const idx = (currentTargetIndex + i) % targetPoints.length;
        if (!targetPoints[idx].completed) {
            return targetPoints[idx];
        }
    }
    return null;
}

function getTargetProgress() {
    const total = targetPoints.length;
    const completed = completedCount;
    const currentTarget = getNextTarget();

    let distance = Infinity;
    if (currentTarget && catheter) {
        distance = catheter.position.distanceTo(currentTarget.position) * 10;
    }

    return { total, completed, currentTarget, distance };
}

function calculateStability(respOffset) {
    const respPenalty = Math.abs(respOffset.y) * 10;
    const movementPenalty = GameState.catheterVelocity * 5;
    return Math.max(0, Math.min(100, 100 - respPenalty - movementPenalty)) / 100;
}

function checkSafety(catheterPos, config) {
    const result = {
        safe: true, warning: false, danger: false, steamPop: false,
        esophagealWarning: false, message: 'ALL CLEAR'
    };

    if (!esophagusMesh) return result;

    const esoPos = esophagusMesh.position;
    const dx = catheterPos.x - esoPos.x;
    const dz = catheterPos.z - esoPos.z;
    const distToEso = Math.sqrt(dx * dx + dz * dz);

    const dangerRadius = 0.6 * config.esophagusSensitivity;
    const warningRadius = 1.0 * config.esophagusSensitivity;
    const currentPower = GameState.currentRFPower;

    if (rfActive && distToEso < dangerRadius) {
        const powerFactor = currentPower > 60 ? 1.5 : 1.0; // More danger at high power
        dangerCounter += 3 * powerFactor;
        result.warning = true;
        result.danger = true;
        result.esophagealWarning = true;
        result.message = '⚠️ ESOPHAGEAL OVERHEATING';
        GameState.safetyScore = Math.max(0, GameState.safetyScore - 0.5);
        GameState.warningCount++;
    } else if (rfActive && distToEso < warningRadius) {
        dangerCounter += 1;
        result.warning = true;
        result.esophagealWarning = true;
        result.message = '⚡ NEAR ESOPHAGUS';
    } else {
        dangerCounter = Math.max(0, dangerCounter - 2);
    }

    // AI thresholds scale with power - higher power = lower safe threshold
    const aiWarningThreshold = 550 - (currentPower - 35) * 2;  // 550W at 35W, down to 440W at 90W
    const aiDangerThreshold = 600 - (currentPower - 35) * 2;   // 600W at 35W, down to 490W at 90W

    if (rfActive && GameState.currentAI > aiWarningThreshold) {
        dangerCounter += 2;
        result.warning = true;
        result.message = '🔥 HIGH AI - REDUCE DURATION';
        if (GameState.currentAI > aiDangerThreshold) {
            dangerCounter += 4;
            result.danger = true;
            result.message = '💥 STEAM POP IMMINENT';
        }
    }

    if (GameState.currentForce > 40) {
        dangerCounter += 1;
        if (!result.warning) {
            result.warning = true;
            result.message = '⚠️ EXCESSIVE FORCE';
        }
    }

    // High power warning
    if (rfActive && currentPower > 70) {
        if (!result.warning) {
            result.warning = true;
            result.message = '⚡ HIGH POWER - CAUTION';
        }
        dangerCounter += (currentPower - 70) * 0.5; // Extra danger accumulation at high power
    }

    // Steam pop threshold adjusted for high power
    const steamPopThreshold = 350 - (currentPower - 35) * 2; // Lower threshold at high power
    if (dangerCounter > steamPopThreshold) {
        result.steamPop = true;
        result.message = '💥 STEAM POP';
    }

    if (GameState.esophagealTemp > 40) {
        result.danger = true;
        result.esophagealWarning = true;
        result.message = '🌡️ ESOPHAGEAL TEMP CRITICAL';
        dangerCounter += 5;
    } else if (GameState.esophagealTemp > 38.5) {
        result.warning = true;
        result.esophagealWarning = true;
        if (!result.danger) result.message = '🌡️ ESOPHAGEAL TEMP ELEVATED';
    }

    result.safe = !result.warning && !result.danger;
    return result;
}

function updateEsophagealTemp(distToEso, config, power = 35) {
    const proximity = Math.max(0, 1 - distToEso / 1.5);
    const powerMultiplier = Math.pow(power / 35, 1.3); // Higher power = faster heating (exponential)
    const heatRate = proximity * 0.15 * config.esophagusSensitivity * powerMultiplier;
    esophagealHeatAccumulator += heatRate;
    GameState.esophagealTemp = Math.min(42, 36.5 + esophagealHeatAccumulator);
}

function coolEsophagus() {
    esophagealHeatAccumulator = Math.max(0, esophagealHeatAccumulator - 0.02);
    GameState.esophagealTemp = 36.5 + esophagealHeatAccumulator;
}

function updateSignalGraphs(config) {
    // Impedance
    let targetImp = 120 + (Math.random() - 0.5) * 4;
    if (rfActive && GameState.currentForce > 5) {
        const dropAmount = Math.min(20, (GameState.currentAI / 500) * 20);
        targetImp = 120 - dropAmount;
    }
    const currentImp = impData[impData.length - 1];
    const newImp = currentImp + (targetImp - currentImp) * 0.15;
    impData.push(newImp);
    impData.shift();

    const impValueEl = document.getElementById('impedance-value');
    if (impValueEl) {
        impValueEl.textContent = `${newImp.toFixed(1)} Ω`;
    }

    // EGM
    const totalLesions = GameState.lesionStats.excellent + GameState.lesionStats.good +
        GameState.lesionStats.fair + GameState.lesionStats.poor;
    const isolationProgress = Math.min(1, totalLesions / 20);
    let amplitude = 1.0 - isolationProgress * 0.8;
    if (rfActive && GameState.currentAI > 300) {
        amplitude *= Math.max(0.1, 1.0 - (GameState.currentAI - 300) / 400);
    }
    egmPhase += 0.15;
    const value = (Math.sin(egmPhase) + Math.sin(egmPhase * 3) * 0.3 + (Math.random() - 0.5) * 0.1) * 25 * amplitude;
    egmData.push(value);
    egmData.shift();

    const egmStatus = document.getElementById('egm-status');
    if (egmStatus) {
        if (isolationProgress > 0.8) {
            egmStatus.textContent = 'ISOLATED';
            egmStatus.className = 'egm-status isolated';
        } else {
            egmStatus.textContent = 'ACTIVE';
            egmStatus.className = 'egm-status active';
        }
    }

    drawGraphs();
}

function drawGraphs() {
    const impCanvas = document.getElementById('impedance-graph');
    const egmCanvas = document.getElementById('egm-graph');

    if (impCanvas) {
        const ctx = impCanvas.getContext('2d');
        const w = impCanvas.width, h = impCanvas.height;
        ctx.clearRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(255,255,255,0.05)';
        ctx.lineWidth = 1;
        for (let y = 10; y < h; y += 10) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }

        ctx.strokeStyle = '#00f2ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < impData.length; i++) {
            const x = (i / (impData.length - 1)) * w;
            const y = h - ((impData[i] - 95) / 50) * h;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
    }

    if (egmCanvas) {
        const ctx = egmCanvas.getContext('2d');
        const w = egmCanvas.width, h = egmCanvas.height;
        ctx.clearRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(255,255,255,0.1)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < egmData.length; i++) {
            const x = (i / (egmData.length - 1)) * w;
            const y = h / 2 - egmData[i];
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
    }
}

// UI Update Functions
function updateTimerDisplay(elapsed) {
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
        scoreEl.textContent = GameState.score.toLocaleString();
        scoreEl.style.transform = 'scale(1.1)';
        setTimeout(() => scoreEl.style.transform = 'scale(1)', 100);
    }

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
        aiEl.style.color = ai >= 400 && ai <= 500 ? 'var(--success)' : ai > 500 ? 'var(--danger)' : 'var(--primary)';
    }

    if (aiFill) {
        const percentage = Math.min(100, (ai / 600) * 100);
        aiFill.style.width = `${percentage}%`;
        aiFill.className = 'ai-fill' + (ai >= 400 && ai <= 500 ? ' optimal' : ai > 550 ? ' danger' : '');
    }

    if (forceEl) forceEl.textContent = Math.round(force);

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

function updateRespiratoryUI(phase) {
    const pathEl = document.getElementById('resp-path');
    const markerEl = document.getElementById('resp-marker');
    const statusEl = document.getElementById('resp-status');

    if (!pathEl || !markerEl) return;

    let pathData = '';
    for (let i = 0; i <= 120; i++) {
        const x = i;
        const localPhase = phase - (i / 120) * Math.PI * 2;
        const y = 15 + Math.sin(localPhase) * 10;
        pathData += (i === 0 ? 'M' : 'L') + `${x},${y}`;
    }
    pathEl.setAttribute('d', pathData);

    const currentY = 15 + Math.sin(phase) * 10;
    markerEl.setAttribute('cx', '60');
    markerEl.setAttribute('cy', currentY.toString());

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

    if (warning) {
        if (safetyResult.danger) {
            warning.classList.add('active');
            if (warningText) warningText.textContent = safetyResult.message;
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
    const temp = GameState.esophagealTemp;

    if (tempEl) {
        tempEl.textContent = `${temp.toFixed(1)}°C`;
        tempEl.style.color = temp > 39 ? 'var(--danger)' : temp > 38 ? 'var(--warning)' : 'var(--primary)';
    }

    if (tempFill) {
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

    const targetEl = document.getElementById('current-target');
    const distanceEl = document.getElementById('target-distance');

    if (targetEl && progress.currentTarget) {
        targetEl.textContent = progress.currentTarget.name;
    }

    if (distanceEl && progress.distance !== Infinity) {
        distanceEl.textContent = `${progress.distance.toFixed(1)}mm`;
    }
}

function updateLesionStatsUI() {
    document.getElementById('lesion-excellent').textContent = GameState.lesionStats.excellent;
    document.getElementById('lesion-good').textContent = GameState.lesionStats.good;
    document.getElementById('lesion-fair').textContent = GameState.lesionStats.fair;
    document.getElementById('lesion-poor').textContent = GameState.lesionStats.poor;

    const total = GameState.lesionStats.excellent + GameState.lesionStats.good +
        GameState.lesionStats.fair + GameState.lesionStats.poor;
    const contiguity = total > 0 ? Math.max(0, 100 - GameState.lesionStats.poor * 10) : 100;
    document.getElementById('contiguity-fill').style.width = `${contiguity}%`;
    document.getElementById('contiguity-value').textContent = `${contiguity}%`;
}

function updateMapIndicator(catheterPos, config) {
    const dot = document.getElementById('catheter-dot');
    if (!dot) return;

    const scale = 40 / config.laRadius;
    const svgX = 100 + catheterPos.x * scale;
    const svgY = 100 - catheterPos.y * scale;

    dot.setAttribute('cx', Math.max(20, Math.min(180, svgX)));
    dot.setAttribute('cy', Math.max(20, Math.min(180, svgY)));
}

function unlockAchievement(id) {
    if (GameState.unlockedAchievements.has(id)) return;
    GameState.unlockedAchievements.add(id);

    const achievementEl = document.querySelector(`[data-achievement="${id}"]`);
    if (achievementEl) {
        achievementEl.classList.remove('locked');
        achievementEl.classList.add('unlocked');
    }
}

function togglePause() {
    if (isGameOver) return;
    isPaused = !isPaused;
    const overlay = document.getElementById('pause-overlay');
    if (overlay) overlay.classList.toggle('active', isPaused);
}

function triggerGameOver(reason) {
    isGameOver = true;
    cancelAnimationFrame(animationId);

    const totalLesions = GameState.lesionStats.excellent + GameState.lesionStats.good +
        GameState.lesionStats.fair + GameState.lesionStats.poor;

    document.getElementById('final-score').textContent = GameState.score.toLocaleString();
    document.getElementById('final-time').textContent = document.getElementById('timer').textContent;
    document.getElementById('final-lesions').textContent = totalLesions;
    document.getElementById('final-isolation').textContent =
        `${Math.round(completedCount / targetPoints.length * 100)}%`;

    if (reason === 'steam-pop') {
        document.getElementById('gameover-icon').textContent = '💥';
        document.getElementById('gameover-title').textContent = 'STEAM POP';
        document.getElementById('gameover-subtitle').textContent =
            'Procedural complication - Patient safety compromised';
    }

    showScreen('gameover');
}

function triggerSuccess() {
    isGameOver = true;
    cancelAnimationFrame(animationId);

    const totalLesions = GameState.lesionStats.excellent + GameState.lesionStats.good +
        GameState.lesionStats.fair + GameState.lesionStats.poor;
    const excellentPercent = totalLesions > 0 ? (GameState.lesionStats.excellent / totalLesions) * 100 : 0;

    let grade = 'C', gradeLabel = 'Needs Improvement';
    if (excellentPercent >= 80 && GameState.safetyScore >= 90) {
        grade = 'A+'; gradeLabel = 'Exceptional Performance';
    } else if (excellentPercent >= 60 && GameState.safetyScore >= 80) {
        grade = 'A'; gradeLabel = 'Excellent Performance';
    } else if (excellentPercent >= 40 && GameState.safetyScore >= 70) {
        grade = 'B'; gradeLabel = 'Good Performance';
    }

    document.getElementById('grade').textContent = grade;
    document.getElementById('grade-label').textContent = gradeLabel;
    document.getElementById('success-score').textContent = GameState.score.toLocaleString();
    document.getElementById('success-time').textContent = document.getElementById('timer').textContent;
    document.getElementById('success-quality').textContent = `${Math.round(excellentPercent)}%`;
    document.getElementById('success-safety').textContent = `${Math.round(GameState.safetyScore)}%`;

    unlockAchievement('full-isolation');
    if (GameState.warningCount === 0) unlockAchievement('safety-first');

    showScreen('success');
}

function onWindowResize() {
    if (!camera || !renderer) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// ============================================
// Beat Saber FPS Mode Integration
// ============================================

const BeatSaberMode = {
    isActive: false,
    originalCameraPos: null,
    originalCameraRot: null,
    beatTargets: [],
    saberGroup: null,
    leftSaber: null,
    rightSaber: null,
    tunnelMesh: null,
    gridFloor: null,
    hitZone: null,
    laneMarkers: [],
    ambientLights: [],
    activeNotes: [],
    score: 0,
    combo: 0,
    maxCombo: 0,
    multiplier: 1,
    health: 100,
    accuracy: [],
    lastBeatTime: 0,
    mouseX: 0,
    mouseY: 0,
    lastMouseX: 0,
    lastMouseY: 0,
    mouseVelocity: { x: 0, y: 0 },
    audioContext: null,

    config: {
        spawnDistance: 25,
        hitDistance: 2.5,
        missDistance: -2,
        noteSpeed: 8,
        spawnRate: 800,
        hitWindow: 0.8,
        noteSize: 0.4,
        saberLength: 1.5,
        colors: {
            left: 0xff2266,
            right: 0x00d4ff,
            leftNote: 0xff3377,
            rightNote: 0x00e5ff,
            excellent: 0x00ff88,
        }
    }
};

// Initialize Beat Saber mode after Three.js setup
function initBeatSaberMode() {
    createBeatEnvironment();
    createSabers();
    initBeatAudio();
    setupBeatSaberControls();
    setupBeatSaberToggle();
    console.log('🎵 Beat Saber Mode initialized');
}

function createBeatEnvironment() {
    // Neon tunnel
    const tunnelGeom = new THREE.CylinderGeometry(8, 8, 60, 32, 1, true);
    const tunnelMat = new THREE.MeshBasicMaterial({
        color: 0x0a0a20,
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.9
    });
    BeatSaberMode.tunnelMesh = new THREE.Mesh(tunnelGeom, tunnelMat);
    BeatSaberMode.tunnelMesh.rotation.x = Math.PI / 2;
    BeatSaberMode.tunnelMesh.position.z = -10;
    BeatSaberMode.tunnelMesh.visible = false;
    scene.add(BeatSaberMode.tunnelMesh);

    // Grid floor
    const gridGeom = new THREE.PlaneGeometry(20, 60, 32, 32);
    const gridMat = new THREE.MeshBasicMaterial({
        color: 0x7b61ff,
        wireframe: true,
        transparent: true,
        opacity: 0.3
    });
    BeatSaberMode.gridFloor = new THREE.Mesh(gridGeom, gridMat);
    BeatSaberMode.gridFloor.rotation.x = -Math.PI / 2;
    BeatSaberMode.gridFloor.position.y = -1.5;
    BeatSaberMode.gridFloor.position.z = -10;
    BeatSaberMode.gridFloor.visible = false;
    scene.add(BeatSaberMode.gridFloor);

    // Lane markers
    const lanePositions = [-1.5, -0.5, 0.5, 1.5];
    lanePositions.forEach((x, i) => {
        const lineGeom = new THREE.PlaneGeometry(0.05, 30);
        const lineMat = new THREE.MeshBasicMaterial({
            color: i < 2 ? BeatSaberMode.config.colors.left : BeatSaberMode.config.colors.right,
            transparent: true,
            opacity: 0.3
        });
        const line = new THREE.Mesh(lineGeom, lineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set(x, -1.49, -10);
        line.visible = false;
        scene.add(line);
        BeatSaberMode.laneMarkers.push(line);
    });

    // Hit zone
    const hitZoneGeom = new THREE.PlaneGeometry(4, 0.2);
    const hitZoneMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.5
    });
    BeatSaberMode.hitZone = new THREE.Mesh(hitZoneGeom, hitZoneMat);
    BeatSaberMode.hitZone.rotation.x = -Math.PI / 2;
    BeatSaberMode.hitZone.position.set(0, -1.45, 0);
    BeatSaberMode.hitZone.visible = false;
    scene.add(BeatSaberMode.hitZone);

    // Ambient lights
    const colors = [0xff2266, 0x00d4ff, 0x7b61ff, 0x00ff88];
    colors.forEach((color, i) => {
        const light = new THREE.PointLight(color, 0.5, 20);
        light.position.set(
            Math.cos(i * Math.PI / 2) * 6,
            2,
            -15 + Math.sin(i * Math.PI / 2) * 5
        );
        light.visible = false;
        scene.add(light);
        BeatSaberMode.ambientLights.push(light);
    });
}

function createSabers() {
    BeatSaberMode.saberGroup = new THREE.Group();

    // Left saber
    BeatSaberMode.leftSaber = createSaber(BeatSaberMode.config.colors.left);
    BeatSaberMode.leftSaber.position.set(-0.5, -0.3, -1);
    BeatSaberMode.saberGroup.add(BeatSaberMode.leftSaber);

    // Right saber
    BeatSaberMode.rightSaber = createSaber(BeatSaberMode.config.colors.right);
    BeatSaberMode.rightSaber.position.set(0.5, -0.3, -1);
    BeatSaberMode.saberGroup.add(BeatSaberMode.rightSaber);

    BeatSaberMode.saberGroup.visible = false;
    scene.add(BeatSaberMode.saberGroup);
}

function createSaber(color) {
    const saber = new THREE.Group();
    const cfg = BeatSaberMode.config;

    // Handle
    const handleGeom = new THREE.CylinderGeometry(0.04, 0.05, 0.3, 16);
    const handleMat = new THREE.MeshStandardMaterial({
        color: 0x222222,
        metalness: 0.8,
        roughness: 0.2
    });
    const handle = new THREE.Mesh(handleGeom, handleMat);
    handle.rotation.x = Math.PI / 2;
    saber.add(handle);

    // Blade
    const bladeGeom = new THREE.CylinderGeometry(0.025, 0.025, cfg.saberLength, 16);
    const bladeMat = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.9
    });
    const blade = new THREE.Mesh(bladeGeom, bladeMat);
    blade.position.z = -cfg.saberLength / 2 - 0.15;
    blade.rotation.x = Math.PI / 2;
    saber.add(blade);
    saber.blade = blade;

    // Glow
    const glowGeom = new THREE.CylinderGeometry(0.05, 0.05, cfg.saberLength, 16);
    const glowMat = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.3
    });
    const glow = new THREE.Mesh(glowGeom, glowMat);
    glow.position.copy(blade.position);
    glow.rotation.copy(blade.rotation);
    saber.add(glow);

    // Tip light
    const tipLight = new THREE.PointLight(color, 0.5, 2);
    tipLight.position.z = -cfg.saberLength - 0.15;
    saber.add(tipLight);
    saber.tipLight = tipLight;

    // Tip sphere
    const tipGeom = new THREE.SphereGeometry(0.04, 16, 16);
    const tipMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const tip = new THREE.Mesh(tipGeom, tipMat);
    tip.position.z = -cfg.saberLength - 0.15;
    saber.add(tip);
    saber.tip = tip;

    return saber;
}

function initBeatAudio() {
    try {
        BeatSaberMode.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
        console.warn('Audio not available');
    }
}

function playBeatHitSound(quality) {
    if (!BeatSaberMode.audioContext) return;
    const ctx = BeatSaberMode.audioContext;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const freq = quality === 'excellent' ? 880 : quality === 'miss' ? 220 : 660;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.5, now + 0.1);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

    osc.start(now);
    osc.stop(now + 0.15);
}

function setupBeatSaberControls() {
    window.addEventListener('mousemove', (e) => {
        if (!BeatSaberMode.isActive) return;

        BeatSaberMode.lastMouseX = BeatSaberMode.mouseX;
        BeatSaberMode.lastMouseY = BeatSaberMode.mouseY;
        BeatSaberMode.mouseX = (e.clientX / window.innerWidth) * 2 - 1;
        BeatSaberMode.mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
        BeatSaberMode.mouseVelocity.x = BeatSaberMode.mouseX - BeatSaberMode.lastMouseX;
        BeatSaberMode.mouseVelocity.y = BeatSaberMode.mouseY - BeatSaberMode.lastMouseY;
    });
}

function setupBeatSaberToggle() {
    const toggleBtn = document.getElementById('beatsaber-toggle');
    if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            toggleBeatSaberMode();
        });
    }

    // Also toggle with 'B' key
    window.addEventListener('keydown', (e) => {
        if (e.code === 'KeyB' && screens.game.classList.contains('active') && !isPaused) {
            toggleBeatSaberMode();
        }
    });
}

function toggleBeatSaberMode() {
    if (BeatSaberMode.isActive) {
        deactivateBeatSaberMode();
    } else {
        activateBeatSaberMode();
    }

    const toggleBtn = document.getElementById('beatsaber-toggle');
    if (toggleBtn) {
        toggleBtn.classList.toggle('active', BeatSaberMode.isActive);
        toggleBtn.querySelector('span:last-child').textContent =
            BeatSaberMode.isActive ? 'Normal Mode' : 'Beat Saber Mode';
    }
}

function activateBeatSaberMode() {
    if (BeatSaberMode.isActive) return;

    console.log('🎵 Activating Beat Saber Mode');
    BeatSaberMode.isActive = true;

    // Store camera state
    BeatSaberMode.originalCameraPos = camera.position.clone();
    BeatSaberMode.originalCameraRot = camera.rotation.clone();

    // Set FPS camera
    camera.position.set(0, 0.5, 3);
    camera.rotation.set(0, 0, 0);

    // Show Beat Saber elements
    BeatSaberMode.tunnelMesh.visible = true;
    BeatSaberMode.gridFloor.visible = true;
    BeatSaberMode.saberGroup.visible = true;
    BeatSaberMode.hitZone.visible = true;
    BeatSaberMode.laneMarkers.forEach(m => m.visible = true);
    BeatSaberMode.ambientLights.forEach(l => l.visible = true);

    // Hide normal anatomy
    if (leftAtrium) leftAtrium.visible = false;
    if (esophagusMesh) esophagusMesh.visible = false;
    if (catheter) catheter.visible = false;

    // Reset Beat Saber state
    BeatSaberMode.score = 0;
    BeatSaberMode.combo = 0;
    BeatSaberMode.multiplier = 1;
    BeatSaberMode.health = 100;
    BeatSaberMode.accuracy = [];
    BeatSaberMode.activeNotes = [];
    BeatSaberMode.lastBeatTime = Date.now();

    // Create UI
    createBeatSaberUI();

    if (BeatSaberMode.audioContext && BeatSaberMode.audioContext.state === 'suspended') {
        BeatSaberMode.audioContext.resume();
    }
}

function deactivateBeatSaberMode() {
    if (!BeatSaberMode.isActive) return;

    console.log('🎵 Deactivating Beat Saber Mode');
    BeatSaberMode.isActive = false;

    // Restore camera
    if (BeatSaberMode.originalCameraPos) {
        camera.position.copy(BeatSaberMode.originalCameraPos);
    }
    if (BeatSaberMode.originalCameraRot) {
        camera.rotation.copy(BeatSaberMode.originalCameraRot);
    }

    // Hide Beat Saber elements
    BeatSaberMode.tunnelMesh.visible = false;
    BeatSaberMode.gridFloor.visible = false;
    BeatSaberMode.saberGroup.visible = false;
    BeatSaberMode.hitZone.visible = false;
    BeatSaberMode.laneMarkers.forEach(m => m.visible = false);
    BeatSaberMode.ambientLights.forEach(l => l.visible = false);

    // Show normal anatomy
    if (leftAtrium) leftAtrium.visible = true;
    if (esophagusMesh) esophagusMesh.visible = true;
    if (catheter) catheter.visible = true;

    // Clear notes
    BeatSaberMode.activeNotes.forEach(note => scene.remove(note));
    BeatSaberMode.activeNotes = [];

    // Remove UI
    removeBeatSaberUI();
}

function createBeatSaberUI() {
    const existing = document.getElementById('beatsaber-hud');
    if (existing) existing.remove();

    const hud = document.createElement('div');
    hud.id = 'beatsaber-hud';
    hud.innerHTML = `
        <div class="beatsaber-score-panel">
            <div class="beatsaber-combo" id="beatsaber-combo">0</div>
            <div class="beatsaber-combo-label">COMBO</div>
            <div class="beatsaber-multiplier" id="beatsaber-multiplier">×1</div>
        </div>
        <div class="beatsaber-main-score">
            <div class="beatsaber-score-value" id="beatsaber-score">0</div>
        </div>
        <div class="beatsaber-health-bar">
            <div class="beatsaber-health-fill" id="beatsaber-health"></div>
        </div>
        <div class="beatsaber-accuracy" id="beatsaber-accuracy">100%</div>
    `;
    document.body.appendChild(hud);

    const feedback = document.createElement('div');
    feedback.id = 'beatsaber-feedback';
    document.body.appendChild(feedback);
}

function removeBeatSaberUI() {
    const hud = document.getElementById('beatsaber-hud');
    const feedback = document.getElementById('beatsaber-feedback');
    if (hud) hud.remove();
    if (feedback) feedback.remove();
}

function updateBeatSaberUI() {
    const scoreEl = document.getElementById('beatsaber-score');
    const comboEl = document.getElementById('beatsaber-combo');
    const multiEl = document.getElementById('beatsaber-multiplier');
    const healthEl = document.getElementById('beatsaber-health');
    const accEl = document.getElementById('beatsaber-accuracy');

    if (scoreEl) scoreEl.textContent = BeatSaberMode.score.toLocaleString();
    if (comboEl) {
        comboEl.textContent = BeatSaberMode.combo;
        comboEl.classList.toggle('high', BeatSaberMode.combo >= 10);
    }
    if (multiEl) multiEl.textContent = `×${BeatSaberMode.multiplier}`;
    if (healthEl) healthEl.style.width = `${BeatSaberMode.health}%`;

    if (accEl && BeatSaberMode.accuracy.length > 0) {
        const avg = BeatSaberMode.accuracy.reduce((a, b) => a + b, 0) / BeatSaberMode.accuracy.length;
        accEl.textContent = `${Math.round(avg * 100)}%`;
    }
}

function createBeatNote(lane, direction, type = 'normal') {
    const cfg = BeatSaberMode.config;
    const isLeft = lane < 2;
    const color = isLeft ? cfg.colors.leftNote : cfg.colors.rightNote;

    const note = new THREE.Group();

    // Cube
    const cubeGeom = new THREE.BoxGeometry(cfg.noteSize, cfg.noteSize, cfg.noteSize);
    const cubeMat = new THREE.MeshStandardMaterial({
        color: color,
        emissive: color,
        emissiveIntensity: 0.4,
        metalness: 0.3,
        roughness: 0.4
    });
    const cube = new THREE.Mesh(cubeGeom, cubeMat);
    note.add(cube);
    note.cube = cube;

    // Arrow
    const arrowGeom = new THREE.ConeGeometry(0.12, 0.2, 4);
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const arrow = new THREE.Mesh(arrowGeom, arrowMat);
    arrow.position.z = -cfg.noteSize / 2 - 0.01;
    arrow.rotation.x = Math.PI / 2;

    const dirAngles = { 'up': 0, 'down': Math.PI, 'left': Math.PI / 2, 'right': -Math.PI / 2 };
    if (dirAngles[direction] !== undefined) {
        arrow.rotation.z = dirAngles[direction];
        note.add(arrow);
    }

    // Glow
    const glowGeom = new THREE.BoxGeometry(cfg.noteSize * 1.3, cfg.noteSize * 1.3, cfg.noteSize * 1.3);
    const glowMat = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.2,
        side: THREE.BackSide
    });
    const glow = new THREE.Mesh(glowGeom, glowMat);
    note.add(glow);
    note.glow = glow;

    // Position
    const lanePositions = [-1.2, -0.4, 0.4, 1.2];
    note.position.x = lanePositions[lane];
    note.position.y = type === 'high' ? 1.0 : type === 'low' ? -0.5 : 0.3;
    note.position.z = -cfg.spawnDistance;

    note.userData = { lane, direction, type, isLeft, spawnTime: Date.now(), isHit: false, isMissed: false };

    return note;
}

function spawnBeatWave() {
    const patterns = [
        [{ lane: 0, dir: 'down' }, { lane: 3, dir: 'down' }],
        [{ lane: 1, dir: 'up' }, { lane: 2, dir: 'up' }],
        [{ lane: 0, dir: 'right' }, { lane: 3, dir: 'left' }],
        [{ lane: 1, dir: 'down', type: 'low' }],
        [{ lane: 2, dir: 'up', type: 'high' }],
    ];

    const pattern = patterns[Math.floor(Math.random() * patterns.length)];
    pattern.forEach(nc => {
        const note = createBeatNote(nc.lane, nc.dir, nc.type || 'normal');
        scene.add(note);
        BeatSaberMode.activeNotes.push(note);
    });
}

function updateBeatNotes(deltaTime) {
    const cfg = BeatSaberMode.config;
    const toRemove = [];

    BeatSaberMode.activeNotes.forEach((note, idx) => {
        if (note.userData.isHit || note.userData.isMissed) {
            toRemove.push(idx);
            return;
        }

        note.position.z += cfg.noteSpeed * deltaTime;
        note.rotation.y += deltaTime * 2;

        const pulse = 1 + Math.sin(Date.now() * 0.01) * 0.05;
        note.glow.scale.setScalar(pulse);

        // Check collision
        if (note.position.z > -cfg.hitDistance && note.position.z < cfg.hitDistance) {
            const hit = checkBeatSaberCollision(note);
            if (hit) {
                handleBeatNoteHit(note, hit.quality);
                toRemove.push(idx);
            }
        }

        // Miss
        if (note.position.z > cfg.hitDistance + 1) {
            handleBeatNoteMiss(note);
            toRemove.push(idx);
        }
    });

    toRemove.sort((a, b) => b - a).forEach(idx => {
        const note = BeatSaberMode.activeNotes[idx];
        scene.remove(note);
        BeatSaberMode.activeNotes.splice(idx, 1);
    });
}

function checkBeatSaberCollision(note) {
    const cfg = BeatSaberMode.config;
    const velocity = Math.sqrt(
        BeatSaberMode.mouseVelocity.x ** 2 +
        BeatSaberMode.mouseVelocity.y ** 2
    );

    if (velocity < 0.01) return null;

    const saber = note.userData.isLeft ? BeatSaberMode.leftSaber : BeatSaberMode.rightSaber;
    if (!saber || !saber.tip) return null;

    const saberWorld = new THREE.Vector3();
    saber.tip.getWorldPosition(saberWorld);

    const distance = saberWorld.distanceTo(note.position);

    if (distance < cfg.noteSize * 2) {
        const timing = Math.abs(note.position.z);
        let quality = timing < cfg.hitWindow * 0.5 && velocity > 0.03 ? 'excellent' : 'good';
        return { quality };
    }

    return null;
}

function handleBeatNoteHit(note, quality) {
    note.userData.isHit = true;

    const baseScore = quality === 'excellent' ? 115 : 100;
    const comboBonus = Math.min(BeatSaberMode.combo * 2, 50);
    const score = (baseScore + comboBonus) * BeatSaberMode.multiplier;

    BeatSaberMode.score += score;
    BeatSaberMode.combo++;
    BeatSaberMode.maxCombo = Math.max(BeatSaberMode.maxCombo, BeatSaberMode.combo);
    BeatSaberMode.accuracy.push(quality === 'excellent' ? 1 : 0.8);

    if (BeatSaberMode.combo >= 8) BeatSaberMode.multiplier = 8;
    else if (BeatSaberMode.combo >= 6) BeatSaberMode.multiplier = 4;
    else if (BeatSaberMode.combo >= 4) BeatSaberMode.multiplier = 2;

    createBeatHitEffect(note.position.clone(), quality, note.userData.isLeft);
    playBeatHitSound(quality);
    updateBeatSaberUI();
}

function handleBeatNoteMiss(note) {
    note.userData.isMissed = true;
    BeatSaberMode.combo = 0;
    BeatSaberMode.multiplier = 1;
    BeatSaberMode.health -= 10;
    BeatSaberMode.accuracy.push(0);

    createBeatMissEffect(note.position.clone());
    playBeatHitSound('miss');
    updateBeatSaberUI();

    if (BeatSaberMode.health <= 0) {
        deactivateBeatSaberMode();
    }
}

function createBeatHitEffect(pos, quality, isLeft) {
    const color = quality === 'excellent' ?
        BeatSaberMode.config.colors.excellent :
        (isLeft ? BeatSaberMode.config.colors.left : BeatSaberMode.config.colors.right);

    const count = quality === 'excellent' ? 20 : 12;
    const particles = [];

    for (let i = 0; i < count; i++) {
        const geom = new THREE.BoxGeometry(0.08, 0.08, 0.08);
        const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
        const p = new THREE.Mesh(geom, mat);
        p.position.copy(pos);
        p.userData.velocity = new THREE.Vector3(
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10
        );
        p.userData.life = 1;
        p.userData.decay = 0.02 + Math.random() * 0.02;
        scene.add(p);
        particles.push(p);
    }

    const flash = new THREE.PointLight(color, 3, 5);
    flash.position.copy(pos);
    scene.add(flash);

    const start = Date.now();
    const anim = () => {
        const elapsed = (Date.now() - start) / 1000;
        particles.forEach(p => {
            p.position.add(p.userData.velocity.clone().multiplyScalar(0.016));
            p.userData.velocity.y -= 0.3;
            p.userData.life -= p.userData.decay;
            p.material.opacity = p.userData.life;
            p.scale.setScalar(p.userData.life);
        });
        flash.intensity = Math.max(0, 3 - elapsed * 10);

        if (elapsed < 0.5) {
            requestAnimationFrame(anim);
        } else {
            particles.forEach(p => scene.remove(p));
            scene.remove(flash);
        }
    };
    anim();

    showBeatScorePopup(pos, quality === 'excellent' ? '★ 115' : '100');
}

function createBeatMissEffect(pos) {
    const xMat = new THREE.MeshBasicMaterial({
        color: 0xff4444,
        transparent: true,
        opacity: 1
    });

    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.1), xMat);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.1), xMat.clone());

    bar1.rotation.z = Math.PI / 4;
    bar2.rotation.z = -Math.PI / 4;
    bar1.position.copy(pos);
    bar2.position.copy(pos);

    scene.add(bar1);
    scene.add(bar2);

    const start = Date.now();
    const anim = () => {
        const elapsed = (Date.now() - start) / 1000;
        const fade = 1 - elapsed * 2;
        bar1.material.opacity = Math.max(0, fade);
        bar2.material.opacity = Math.max(0, fade);
        bar1.position.y += 0.02;
        bar2.position.y += 0.02;

        if (elapsed < 0.5) {
            requestAnimationFrame(anim);
        } else {
            scene.remove(bar1);
            scene.remove(bar2);
        }
    };
    anim();

    showBeatScorePopup(pos, 'MISS', true);
}

function showBeatScorePopup(worldPos, text, isMiss = false) {
    const container = document.getElementById('beatsaber-feedback');
    if (!container) return;

    const vector = worldPos.clone().project(camera);
    const x = (vector.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-vector.y * 0.5 + 0.5) * window.innerHeight;

    const popup = document.createElement('div');
    popup.className = `beatsaber-popup${isMiss ? ' miss' : ''}`;
    popup.style.left = `${x}px`;
    popup.style.top = `${y}px`;
    popup.textContent = text;

    container.appendChild(popup);
    setTimeout(() => popup.remove(), 500);
}

function updateBeatSaberSabers() {
    if (!BeatSaberMode.saberGroup.visible) return;

    const smoothing = 0.15;

    // Left saber
    const leftTargetX = -0.8 + BeatSaberMode.mouseX * 0.5;
    const leftTargetY = -0.2 + BeatSaberMode.mouseY * 0.8;

    BeatSaberMode.leftSaber.position.x += (leftTargetX - BeatSaberMode.leftSaber.position.x) * smoothing;
    BeatSaberMode.leftSaber.position.y += (leftTargetY - BeatSaberMode.leftSaber.position.y) * smoothing;
    BeatSaberMode.leftSaber.rotation.x = BeatSaberMode.mouseVelocity.y * 5;
    BeatSaberMode.leftSaber.rotation.y = -BeatSaberMode.mouseVelocity.x * 5;

    // Right saber
    const rightTargetX = 0.8 + BeatSaberMode.mouseX * 0.5;
    const rightTargetY = -0.2 + BeatSaberMode.mouseY * 0.8;

    BeatSaberMode.rightSaber.position.x += (rightTargetX - BeatSaberMode.rightSaber.position.x) * smoothing;
    BeatSaberMode.rightSaber.position.y += (rightTargetY - BeatSaberMode.rightSaber.position.y) * smoothing;
    BeatSaberMode.rightSaber.rotation.x = BeatSaberMode.mouseVelocity.y * 5;
    BeatSaberMode.rightSaber.rotation.y = BeatSaberMode.mouseVelocity.x * 5;

    // Glow based on velocity
    const velocity = Math.sqrt(
        BeatSaberMode.mouseVelocity.x ** 2 +
        BeatSaberMode.mouseVelocity.y ** 2
    );
    const glowIntensity = 0.5 + velocity * 20;
    BeatSaberMode.leftSaber.tipLight.intensity = glowIntensity;
    BeatSaberMode.rightSaber.tipLight.intensity = glowIntensity;
}

function updateBeatSaberMode(deltaTime) {
    if (!BeatSaberMode.isActive) return;

    const now = Date.now();

    // Update sabers
    updateBeatSaberSabers();

    // Spawn notes
    if (now - BeatSaberMode.lastBeatTime > BeatSaberMode.config.spawnRate) {
        spawnBeatWave();
        BeatSaberMode.lastBeatTime = now;
    }

    // Update notes
    updateBeatNotes(deltaTime);

    // Animate ambient lights
    const time = now * 0.001;
    BeatSaberMode.ambientLights.forEach((light, i) => {
        light.intensity = 0.3 + Math.sin(time * 2 + i) * 0.2;
    });
}

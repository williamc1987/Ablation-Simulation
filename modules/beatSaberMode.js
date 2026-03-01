// ============================================
// Beat Saber FPS Mode - First Person Ablation
// ============================================
// A rhythm-action inspired module where ablation targets 
// fly toward the player in first-person view

const BeatSaberMode = {
    isActive: false,
    originalCameraPos: null,
    originalCameraRot: null,
    beatTargets: [],
    saberGroup: null,
    leftSaber: null,
    rightSaber: null,
    saberTrails: { left: [], right: [] },
    bpm: 120,
    beatInterval: 500, // ms per beat
    lastBeatTime: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    multiplier: 1,
    health: 100,
    accuracy: [],
    currentWave: 0,
    wavesCompleted: 0,
    totalWaves: 4,
    activeNotes: [],
    notePool: [],
    slashEffects: [],
    particleSystems: [],
    audioContext: null,
    oscillators: [],
    tunnelMesh: null,
    gridFloor: null,
    ambientLights: [],
    beatPulseElements: [],
    mouseX: 0,
    mouseY: 0,
    lastMouseX: 0,
    lastMouseY: 0,
    mouseVelocity: { x: 0, y: 0 },
    isSlashing: false,
    slashStartTime: 0,

    // Configuration
    config: {
        spawnDistance: 25,      // How far notes spawn
        hitDistance: 2.5,       // Distance at which notes can be hit
        missDistance: -2,       // Distance at which notes are missed
        noteSpeed: 8,           // Base note speed
        spawnRate: 800,         // Ms between spawns
        hitWindow: 0.8,         // Timing window for perfect hit
        noteSize: 0.4,          // Size of note cubes
        saberLength: 1.5,       // Saber blade length
        trailLength: 15,        // Saber trail point count
        colors: {
            left: 0xff2266,     // Pink/Red saber
            right: 0x00d4ff,    // Cyan saber
            leftNote: 0xff3377,
            rightNote: 0x00e5ff,
            excellent: 0x00ff88,
            good: 0x66dd66,
            miss: 0xff4444,
            combo: 0xffd700
        }
    }
};

// ============================================
// Initialization
// ============================================

export function initBeatSaberMode(scene, camera, renderer) {
    BeatSaberMode.scene = scene;
    BeatSaberMode.camera = camera;
    BeatSaberMode.renderer = renderer;

    // Store original camera state
    BeatSaberMode.originalCameraPos = camera.position.clone();
    BeatSaberMode.originalCameraRot = camera.rotation.clone();

    // Create the Beat Saber environment
    createBeatEnvironment();
    createSabers();
    initAudio();

    // Mouse/touch tracking for sabers
    setupSaberControls();

    console.log('🎵 Beat Saber Mode initialized');
}

// ============================================
// Environment Creation
// ============================================

function createBeatEnvironment() {
    const scene = BeatSaberMode.scene;

    // Neon tunnel effect
    const tunnelGeom = new THREE.CylinderGeometry(8, 8, 60, 32, 1, true);
    const tunnelMat = new THREE.ShaderMaterial({
        uniforms: {
            time: { value: 0 },
            color1: { value: new THREE.Color(0x0a0a20) },
            color2: { value: new THREE.Color(0x1a0a30) }
        },
        vertexShader: `
            varying vec2 vUv;
            varying vec3 vPosition;
            void main() {
                vUv = uv;
                vPosition = position;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float time;
            uniform vec3 color1;
            uniform vec3 color2;
            varying vec2 vUv;
            varying vec3 vPosition;
            void main() {
                float stripe = sin(vUv.y * 40.0 + time * 2.0) * 0.5 + 0.5;
                stripe = step(0.95, stripe);
                vec3 base = mix(color1, color2, vUv.y);
                vec3 glow = vec3(0.5, 0.0, 1.0) * stripe * 0.3;
                gl_FragColor = vec4(base + glow, 0.9);
            }
        `,
        side: THREE.BackSide,
        transparent: true
    });

    BeatSaberMode.tunnelMesh = new THREE.Mesh(tunnelGeom, tunnelMat);
    BeatSaberMode.tunnelMesh.rotation.x = Math.PI / 2;
    BeatSaberMode.tunnelMesh.position.z = -10;
    BeatSaberMode.tunnelMesh.visible = false;
    scene.add(BeatSaberMode.tunnelMesh);

    // Neon grid floor
    const gridGeom = new THREE.PlaneGeometry(20, 60, 32, 32);
    const gridMat = new THREE.ShaderMaterial({
        uniforms: {
            time: { value: 0 },
            pulseIntensity: { value: 0 }
        },
        vertexShader: `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float time;
            uniform float pulseIntensity;
            varying vec2 vUv;
            void main() {
                vec2 grid = abs(fract(vUv * 20.0 - 0.5) - 0.5);
                float line = min(grid.x, grid.y);
                float glow = 1.0 - smoothstep(0.0, 0.05, line);
                vec3 color = mix(vec3(0.1, 0.0, 0.3), vec3(0.5, 0.0, 1.0), glow);
                color += vec3(0.2, 0.4, 1.0) * pulseIntensity * glow;
                float fade = 1.0 - vUv.y;
                gl_FragColor = vec4(color, glow * 0.5 * fade);
            }
        `,
        transparent: true,
        depthWrite: false
    });

    BeatSaberMode.gridFloor = new THREE.Mesh(gridGeom, gridMat);
    BeatSaberMode.gridFloor.rotation.x = -Math.PI / 2;
    BeatSaberMode.gridFloor.position.y = -1.5;
    BeatSaberMode.gridFloor.position.z = -10;
    BeatSaberMode.gridFloor.visible = false;
    scene.add(BeatSaberMode.gridFloor);

    // Ambient glow lights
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

    // Create lane markers
    createLaneMarkers();
}

function createLaneMarkers() {
    const scene = BeatSaberMode.scene;
    const lanePositions = [-1.5, -0.5, 0.5, 1.5];

    BeatSaberMode.laneMarkers = [];

    lanePositions.forEach((x, i) => {
        // Lane line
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

    // Hit zone indicator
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
}

// ============================================
// Saber Creation
// ============================================

function createSabers() {
    const scene = BeatSaberMode.scene;
    BeatSaberMode.saberGroup = new THREE.Group();

    // Left saber (red/pink)
    BeatSaberMode.leftSaber = createSaber(BeatSaberMode.config.colors.left);
    BeatSaberMode.leftSaber.position.set(-0.5, -0.3, -1);
    BeatSaberMode.saberGroup.add(BeatSaberMode.leftSaber);

    // Right saber (cyan/blue)  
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

    // Blade (glowing cylinder)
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

    // Blade glow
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

    // Point light at tip
    const tipLight = new THREE.PointLight(color, 0.5, 2);
    tipLight.position.z = -cfg.saberLength - 0.15;
    saber.add(tipLight);
    saber.tipLight = tipLight;

    // Blade tip glow sphere
    const tipGeom = new THREE.SphereGeometry(0.04, 16, 16);
    const tipMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const tip = new THREE.Mesh(tipGeom, tipMat);
    tip.position.z = -cfg.saberLength - 0.15;
    saber.add(tip);
    saber.tip = tip;

    return saber;
}

// ============================================
// Note/Target Creation
// ============================================

function createBeatNote(lane, direction, type = 'normal') {
    const cfg = BeatSaberMode.config;
    const isLeft = lane < 2;
    const color = isLeft ? cfg.colors.leftNote : cfg.colors.rightNote;

    const note = new THREE.Group();

    // Main cube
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

    // Direction arrow
    const arrowGeom = new THREE.ConeGeometry(0.12, 0.2, 4);
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const arrow = new THREE.Mesh(arrowGeom, arrowMat);
    arrow.position.z = -cfg.noteSize / 2 - 0.01;
    arrow.rotation.x = Math.PI / 2;

    // Rotate arrow based on direction
    const directionAngles = {
        'up': 0,
        'down': Math.PI,
        'left': Math.PI / 2,
        'right': -Math.PI / 2,
        'up-left': Math.PI / 4,
        'up-right': -Math.PI / 4,
        'down-left': Math.PI * 3 / 4,
        'down-right': -Math.PI * 3 / 4,
        'any': null
    };

    if (directionAngles[direction] !== null) {
        arrow.rotation.z = directionAngles[direction];
        note.add(arrow);
    } else {
        // Dot note (any direction)
        const dotGeom = new THREE.CircleGeometry(0.08, 16);
        const dotMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
        const dot = new THREE.Mesh(dotGeom, dotMat);
        dot.position.z = -cfg.noteSize / 2 - 0.01;
        note.add(dot);
    }

    // Outer glow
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

    // Position in lane
    const lanePositions = [-1.2, -0.4, 0.4, 1.2];
    note.position.x = lanePositions[lane];
    note.position.y = type === 'high' ? 1.0 : type === 'low' ? -0.5 : 0.3;
    note.position.z = -cfg.spawnDistance;

    // Metadata
    note.userData = {
        lane,
        direction,
        type,
        isLeft,
        spawnTime: Date.now(),
        isHit: false,
        isMissed: false
    };

    return note;
}

// ============================================
// Audio System
// ============================================

function initAudio() {
    try {
        BeatSaberMode.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
        console.warn('Audio not available');
    }
}

function playHitSound(quality) {
    if (!BeatSaberMode.audioContext) return;

    const ctx = BeatSaberMode.audioContext;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    const freqs = {
        excellent: [880, 1320],
        good: [660, 880],
        miss: [220, 110]
    };

    const [f1, f2] = freqs[quality] || freqs.good;

    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.exponentialRampToValueAtTime(f2, now + 0.1);

    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

    osc.start(now);
    osc.stop(now + 0.15);
}

function playBeatPulse() {
    if (!BeatSaberMode.audioContext) return;

    const ctx = BeatSaberMode.audioContext;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.value = 80;

    osc.connect(gain);
    gain.connect(ctx.destination);

    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);

    osc.start(now);
    osc.stop(now + 0.1);
}

// ============================================
// Controls
// ============================================

function setupSaberControls() {
    window.addEventListener('mousemove', (e) => {
        if (!BeatSaberMode.isActive) return;

        BeatSaberMode.lastMouseX = BeatSaberMode.mouseX;
        BeatSaberMode.lastMouseY = BeatSaberMode.mouseY;

        BeatSaberMode.mouseX = (e.clientX / window.innerWidth) * 2 - 1;
        BeatSaberMode.mouseY = -(e.clientY / window.innerHeight) * 2 + 1;

        BeatSaberMode.mouseVelocity.x = BeatSaberMode.mouseX - BeatSaberMode.lastMouseX;
        BeatSaberMode.mouseVelocity.y = BeatSaberMode.mouseY - BeatSaberMode.lastMouseY;
    });

    window.addEventListener('mousedown', () => {
        if (!BeatSaberMode.isActive) return;
        BeatSaberMode.isSlashing = true;
        BeatSaberMode.slashStartTime = Date.now();
    });

    window.addEventListener('mouseup', () => {
        BeatSaberMode.isSlashing = false;
    });
}

// ============================================
// Game Logic
// ============================================

function spawnWave() {
    const patterns = [
        // Simple alternating
        [{ lane: 0, dir: 'down' }, { lane: 3, dir: 'down' }],
        [{ lane: 1, dir: 'up' }, { lane: 2, dir: 'up' }],
        // Cross pattern
        [{ lane: 0, dir: 'right' }, { lane: 3, dir: 'left' }],
        // Single notes
        [{ lane: 1, dir: 'down', type: 'low' }],
        [{ lane: 2, dir: 'up', type: 'high' }],
        // Fast doubles
        [{ lane: 0, dir: 'any' }, { lane: 1, dir: 'any' }],
        [{ lane: 2, dir: 'any' }, { lane: 3, dir: 'any' }]
    ];

    const pattern = patterns[Math.floor(Math.random() * patterns.length)];

    pattern.forEach(noteConfig => {
        const note = createBeatNote(
            noteConfig.lane,
            noteConfig.dir,
            noteConfig.type || 'normal'
        );
        BeatSaberMode.scene.add(note);
        BeatSaberMode.activeNotes.push(note);
    });
}

function updateNotes(deltaTime) {
    const cfg = BeatSaberMode.config;
    const notesToRemove = [];

    BeatSaberMode.activeNotes.forEach((note, index) => {
        if (note.userData.isHit || note.userData.isMissed) {
            notesToRemove.push(index);
            return;
        }

        // Move note toward player
        note.position.z += cfg.noteSpeed * deltaTime;

        // Rotation animation
        note.rotation.y += deltaTime * 2;

        // Scale pulse
        const pulse = 1 + Math.sin(Date.now() * 0.01) * 0.05;
        note.glow.scale.setScalar(pulse);

        // Check for collision with sabers
        if (note.position.z > -cfg.hitDistance && note.position.z < cfg.hitDistance) {
            const hit = checkSaberCollision(note);
            if (hit) {
                handleNoteHit(note, hit.quality);
                notesToRemove.push(index);
            }
        }

        // Check for miss
        if (note.position.z > cfg.hitDistance + 1) {
            handleNoteMiss(note);
            notesToRemove.push(index);
        }
    });

    // Remove processed notes (in reverse to maintain indices)
    notesToRemove.sort((a, b) => b - a).forEach(index => {
        const note = BeatSaberMode.activeNotes[index];
        BeatSaberMode.scene.remove(note);
        BeatSaberMode.activeNotes.splice(index, 1);
    });
}

function checkSaberCollision(note) {
    const cfg = BeatSaberMode.config;
    const velocity = Math.sqrt(
        BeatSaberMode.mouseVelocity.x ** 2 +
        BeatSaberMode.mouseVelocity.y ** 2
    );

    // Need minimum velocity to hit
    if (velocity < 0.01) return null;

    const saber = note.userData.isLeft ? BeatSaberMode.leftSaber : BeatSaberMode.rightSaber;
    if (!saber) return null;

    // Get saber world position
    const saberWorld = new THREE.Vector3();
    saber.tip.getWorldPosition(saberWorld);

    // Check distance to note
    const distance = saberWorld.distanceTo(note.position);

    if (distance < cfg.noteSize * 2) {
        // Calculate quality based on timing and precision
        const timing = Math.abs(note.position.z);
        let quality = 'good';

        if (timing < cfg.hitWindow * 0.5 && velocity > 0.03) {
            quality = 'excellent';
        } else if (timing > cfg.hitWindow) {
            quality = 'miss';
            return null;
        }

        return { quality };
    }

    return null;
}

function handleNoteHit(note, quality) {
    note.userData.isHit = true;

    // Score calculation
    const baseScore = quality === 'excellent' ? 115 : 100;
    const comboBonus = Math.min(BeatSaberMode.combo * 2, 50);
    const score = (baseScore + comboBonus) * BeatSaberMode.multiplier;

    BeatSaberMode.score += score;
    BeatSaberMode.combo++;
    BeatSaberMode.maxCombo = Math.max(BeatSaberMode.maxCombo, BeatSaberMode.combo);
    BeatSaberMode.accuracy.push(quality === 'excellent' ? 1 : 0.8);

    // Update multiplier
    if (BeatSaberMode.combo >= 8) BeatSaberMode.multiplier = 8;
    else if (BeatSaberMode.combo >= 6) BeatSaberMode.multiplier = 4;
    else if (BeatSaberMode.combo >= 4) BeatSaberMode.multiplier = 2;

    // Create hit effect
    createHitEffect(note.position.clone(), quality, note.userData.isLeft);

    // Sound
    playHitSound(quality);

    // Update UI
    updateBeatSaberUI();
}

function handleNoteMiss(note) {
    note.userData.isMissed = true;

    BeatSaberMode.combo = 0;
    BeatSaberMode.multiplier = 1;
    BeatSaberMode.health -= 10;
    BeatSaberMode.accuracy.push(0);

    // Miss effect
    createMissEffect(note.position.clone());
    playHitSound('miss');

    // Update UI
    updateBeatSaberUI();

    // Check game over
    if (BeatSaberMode.health <= 0) {
        endBeatSaberMode('failed');
    }
}

// ============================================
// Visual Effects
// ============================================

function createHitEffect(position, quality, isLeft) {
    const scene = BeatSaberMode.scene;
    const color = quality === 'excellent' ?
        BeatSaberMode.config.colors.excellent :
        (isLeft ? BeatSaberMode.config.colors.left : BeatSaberMode.config.colors.right);

    // Explosion particles
    const particleCount = quality === 'excellent' ? 30 : 20;
    const particles = [];

    for (let i = 0; i < particleCount; i++) {
        const geom = new THREE.BoxGeometry(0.08, 0.08, 0.08);
        const mat = new THREE.MeshBasicMaterial({
            color: color,
            transparent: true,
            opacity: 1
        });
        const particle = new THREE.Mesh(geom, mat);
        particle.position.copy(position);

        // Random velocity
        particle.userData.velocity = new THREE.Vector3(
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10
        );
        particle.userData.life = 1;
        particle.userData.decay = 0.02 + Math.random() * 0.02;

        scene.add(particle);
        particles.push(particle);
    }

    // Flash light
    const flash = new THREE.PointLight(color, 3, 5);
    flash.position.copy(position);
    scene.add(flash);

    // Animate and cleanup
    const startTime = Date.now();
    const animate = () => {
        const elapsed = (Date.now() - startTime) / 1000;

        particles.forEach(p => {
            p.position.add(p.userData.velocity.clone().multiplyScalar(0.016));
            p.userData.velocity.y -= 0.3; // Gravity
            p.userData.life -= p.userData.decay;
            p.material.opacity = p.userData.life;
            p.scale.setScalar(p.userData.life);
        });

        flash.intensity = Math.max(0, 3 - elapsed * 10);

        if (elapsed < 0.5) {
            requestAnimationFrame(animate);
        } else {
            particles.forEach(p => scene.remove(p));
            scene.remove(flash);
        }
    };
    animate();

    // Score popup
    showScorePopup(position, quality === 'excellent' ? '★ 115' : '100');
}

function createMissEffect(position) {
    const scene = BeatSaberMode.scene;

    // Red X effect
    const xMat = new THREE.MeshBasicMaterial({
        color: BeatSaberMode.config.colors.miss,
        transparent: true,
        opacity: 1
    });

    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.1), xMat);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.1), xMat.clone());

    bar1.rotation.z = Math.PI / 4;
    bar2.rotation.z = -Math.PI / 4;

    bar1.position.copy(position);
    bar2.position.copy(position);

    scene.add(bar1);
    scene.add(bar2);

    const startTime = Date.now();
    const animate = () => {
        const elapsed = (Date.now() - startTime) / 1000;
        const fade = 1 - elapsed * 2;

        bar1.material.opacity = Math.max(0, fade);
        bar2.material.opacity = Math.max(0, fade);
        bar1.position.y += 0.02;
        bar2.position.y += 0.02;

        if (elapsed < 0.5) {
            requestAnimationFrame(animate);
        } else {
            scene.remove(bar1);
            scene.remove(bar2);
        }
    };
    animate();

    showScorePopup(position, 'MISS', true);
}

function showScorePopup(worldPos, text, isMiss = false) {
    const container = document.getElementById('beatsaber-feedback');
    if (!container) return;

    const vector = worldPos.clone().project(BeatSaberMode.camera);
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

// ============================================
// Update Loop
// ============================================

function updateBeatSaberMode(deltaTime) {
    if (!BeatSaberMode.isActive) return;

    const now = Date.now();
    const time = now * 0.001;

    // Update shader uniforms
    if (BeatSaberMode.tunnelMesh.material.uniforms) {
        BeatSaberMode.tunnelMesh.material.uniforms.time.value = time;
    }
    if (BeatSaberMode.gridFloor.material.uniforms) {
        BeatSaberMode.gridFloor.material.uniforms.time.value = time;

        // Beat pulse
        const beatPhase = (now % BeatSaberMode.beatInterval) / BeatSaberMode.beatInterval;
        const pulse = Math.max(0, 1 - beatPhase * 3);
        BeatSaberMode.gridFloor.material.uniforms.pulseIntensity.value = pulse;
    }

    // Update sabers based on mouse
    updateSabers();

    // Spawn notes
    if (now - BeatSaberMode.lastBeatTime > BeatSaberMode.config.spawnRate) {
        spawnWave();
        BeatSaberMode.lastBeatTime = now;
        playBeatPulse();
    }

    // Update notes
    updateNotes(deltaTime);

    // Ambient light animation
    BeatSaberMode.ambientLights.forEach((light, i) => {
        light.intensity = 0.3 + Math.sin(time * 2 + i) * 0.2;
    });
}

function updateSabers() {
    if (!BeatSaberMode.saberGroup.visible) return;

    const smoothing = 0.15;

    // Left saber follows inverted mouse X, follows mouse Y
    const leftTargetX = -0.8 + BeatSaberMode.mouseX * 0.5;
    const leftTargetY = -0.2 + BeatSaberMode.mouseY * 0.8;

    BeatSaberMode.leftSaber.position.x += (leftTargetX - BeatSaberMode.leftSaber.position.x) * smoothing;
    BeatSaberMode.leftSaber.position.y += (leftTargetY - BeatSaberMode.leftSaber.position.y) * smoothing;

    // Saber rotation based on velocity
    BeatSaberMode.leftSaber.rotation.x = BeatSaberMode.mouseVelocity.y * 5;
    BeatSaberMode.leftSaber.rotation.y = -BeatSaberMode.mouseVelocity.x * 5;

    // Right saber
    const rightTargetX = 0.8 + BeatSaberMode.mouseX * 0.5;
    const rightTargetY = -0.2 + BeatSaberMode.mouseY * 0.8;

    BeatSaberMode.rightSaber.position.x += (rightTargetX - BeatSaberMode.rightSaber.position.x) * smoothing;
    BeatSaberMode.rightSaber.position.y += (rightTargetY - BeatSaberMode.rightSaber.position.y) * smoothing;

    BeatSaberMode.rightSaber.rotation.x = BeatSaberMode.mouseVelocity.y * 5;
    BeatSaberMode.rightSaber.rotation.y = BeatSaberMode.mouseVelocity.x * 5;

    // Glow intensity based on slash
    const velocity = Math.sqrt(
        BeatSaberMode.mouseVelocity.x ** 2 +
        BeatSaberMode.mouseVelocity.y ** 2
    );
    const glowIntensity = 0.5 + velocity * 20;

    BeatSaberMode.leftSaber.tipLight.intensity = glowIntensity;
    BeatSaberMode.rightSaber.tipLight.intensity = glowIntensity;
}

// ============================================
// UI
// ============================================

function createBeatSaberUI() {
    // Remove existing UI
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

    // Feedback container
    const feedback = document.createElement('div');
    feedback.id = 'beatsaber-feedback';
    document.body.appendChild(feedback);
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

function removeBeatSaberUI() {
    const hud = document.getElementById('beatsaber-hud');
    const feedback = document.getElementById('beatsaber-feedback');
    if (hud) hud.remove();
    if (feedback) feedback.remove();
}

// ============================================
// Mode Toggle
// ============================================

export function toggleBeatSaberMode(scene, camera) {
    if (BeatSaberMode.isActive) {
        deactivateBeatSaberMode(camera);
    } else {
        activateBeatSaberMode(scene, camera);
    }
    return BeatSaberMode.isActive;
}

export function activateBeatSaberMode(scene, camera) {
    if (BeatSaberMode.isActive) return;

    console.log('🎵 Activating Beat Saber Mode');
    BeatSaberMode.isActive = true;

    // Store original camera
    BeatSaberMode.originalCameraPos = camera.position.clone();
    BeatSaberMode.originalCameraRot = camera.rotation.clone();

    // Set FPS camera position
    camera.position.set(0, 0.5, 3);
    camera.rotation.set(0, 0, 0);

    // Show Beat Saber elements
    BeatSaberMode.tunnelMesh.visible = true;
    BeatSaberMode.gridFloor.visible = true;
    BeatSaberMode.saberGroup.visible = true;
    BeatSaberMode.hitZone.visible = true;
    BeatSaberMode.laneMarkers.forEach(m => m.visible = true);
    BeatSaberMode.ambientLights.forEach(l => l.visible = true);

    // Reset game state
    BeatSaberMode.score = 0;
    BeatSaberMode.combo = 0;
    BeatSaberMode.multiplier = 1;
    BeatSaberMode.health = 100;
    BeatSaberMode.accuracy = [];
    BeatSaberMode.activeNotes = [];
    BeatSaberMode.lastBeatTime = Date.now();

    // Create UI
    createBeatSaberUI();

    // Resume audio context if needed
    if (BeatSaberMode.audioContext && BeatSaberMode.audioContext.state === 'suspended') {
        BeatSaberMode.audioContext.resume();
    }
}

export function deactivateBeatSaberMode(camera) {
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

    // Clear active notes
    BeatSaberMode.activeNotes.forEach(note => {
        BeatSaberMode.scene.remove(note);
    });
    BeatSaberMode.activeNotes = [];

    // Remove UI
    removeBeatSaberUI();
}

function endBeatSaberMode(reason) {
    console.log(`Beat Saber Mode ended: ${reason}`);
    // Could show results screen here
    deactivateBeatSaberMode(BeatSaberMode.camera);
}

// ============================================
// Exports
// ============================================

export { BeatSaberMode, updateBeatSaberMode };

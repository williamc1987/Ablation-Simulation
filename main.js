import { createCatheter, updateCatheter } from './catheter.js';
import { tryCreateLesion } from './lesionManager.js';
import { checkSafety } from './safety.js';
import { addScore } from './score.js';
import { updateSignals } from './signalMonitor.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050a0f);

const camera = new THREE.PerspectiveCamera(
    75, window.innerWidth / window.innerHeight, 0.1, 1000
);
camera.position.set(0, 2, 6);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
document.body.appendChild(renderer.domElement);

/* Lighting */
const ambientLight = new THREE.AmbientLight(0x4040ff, 0.4);
scene.add(ambientLight);

const pointLight = new THREE.PointLight(0xffffff, 1.2);
pointLight.position.set(5, 5, 5);
scene.add(pointLight);

const catheterLight = new THREE.PointLight(0x00f2ff, 0.5, 2);
scene.add(catheterLight);

/* Left Atrium Shell */
const laRadius = 2.5;
const laGeometry = new THREE.SphereGeometry(laRadius, 48, 48);
const laMaterial = new THREE.MeshPhongMaterial({
    color: 0x112244,
    transparent: true,
    opacity: 0.2,
    side: THREE.BackSide,
    shininess: 100
});
const leftAtrium = new THREE.Mesh(laGeometry, laMaterial);
scene.add(leftAtrium);

const laWireframe = new THREE.Mesh(
    laGeometry,
    new THREE.MeshBasicMaterial({ color: 0x224488, wireframe: true, transparent: true, opacity: 0.1 })
);
scene.add(laWireframe);

/* WACA Target Ring */
const ringGeometry = new THREE.TorusGeometry(1.5, 0.03, 16, 100);
const ringMaterial = new THREE.MeshBasicMaterial({
    color: 0x00ff88,
    transparent: true,
    opacity: 0.6
});
const wacaRing = new THREE.Mesh(ringGeometry, ringMaterial);
wacaRing.rotation.x = Math.PI / 2;
wacaRing.position.y = -0.5;
scene.add(wacaRing);

/* Esophagus (danger zone) */
const esophagus = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 5, 32),
    new THREE.MeshPhongMaterial({ color: 0xff3333, transparent: true, opacity: 0.3, emissive: 0x440000 })
);
esophagus.position.set(-1.8, 0, -0.5);
scene.add(esophagus);

/* Catheter */
const catheter = createCatheter(scene);

/* Metrics */
let rfActive = false;
let ablationStartTime = 0;
let currentAI = 0;
let currentForce = 0;

window.addEventListener('mousedown', () => {
    rfActive = true;
    ablationStartTime = Date.now();
});
window.addEventListener('mouseup', () => {
    rfActive = false;
    currentAI = 0; // Reset AI on release as per user's "duration determine lesion"
});

/* Game Loop */
function animate() {
    requestAnimationFrame(animate);

    updateCatheter(catheter);
    catheterLight.position.copy(catheter.position);

    // --- Force Calculation ---
    // If we push against the atrial wall (radius 2.5)
    const distToCenter = catheter.position.length();
    const penetration = Math.max(0, distToCenter - (laRadius - 0.2)); // Force starts before visual wall for immersion
    currentForce = Math.min(60, penetration * 150 + (Math.random() * 2));
    document.getElementById('force-value').innerText = `${currentForce.toFixed(0)}g`;

    if (rfActive) {
        // --- AI Calculation ---
        // 10s -> 400, 20s -> 500. Derived as AI = 192 * (t * F/15)^0.33
        const durationSec = (Date.now() - ablationStartTime) / 1000;
        const forceFactor = (currentForce + 1) / 15; // Avoid div zero, Normalize to 15g
        currentAI = 192 * Math.pow(durationSec * forceFactor, 0.33);

        const aiElement = document.getElementById('ai-value');
        aiElement.innerText = Math.round(currentAI);
        aiElement.style.color = currentAI > 400 ? 'var(--success)' : 'var(--primary)';

        const lesion = tryCreateLesion(catheter.position, scene, wacaRing);
        if (lesion) {
            addScore(lesion.quality);
        }
        checkSafety(catheter.position, esophagus);

        catheter.material.emissive.setHex(0xffaa00);
        catheterLight.intensity = 2;
        catheterLight.color.setHex(0xffaa00);
    } else {
        document.getElementById('ai-value').innerText = '0';
        catheter.material.emissive.setHex(0x000000);
        catheterLight.intensity = 0.5;
        catheterLight.color.setHex(0x00f2ff);
        checkSafety(catheter.position, esophagus, false);
    }

    updateSignals(rfActive, currentForce, currentAI);
    renderer.render(scene, camera);
}

animate();


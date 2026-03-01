// ============================================
// Signal Monitor Module
// ============================================

import { GameState } from './gameState.js';

let impData = new Array(60).fill(120);
let egmData = new Array(120).fill(0);
let egmPhase = 0;
let isolationProgress = 0;

const impCanvas = document.getElementById('impedance-graph');
const impCtx = impCanvas?.getContext('2d');
const egmCanvas = document.getElementById('egm-graph');
const egmCtx = egmCanvas?.getContext('2d');

export function updateSignalGraphs(isAblating, currentForce, currentAI) {
    updateImpedance(isAblating, currentForce, currentAI);
    updateEGM(isAblating, currentAI);
    drawGraphs();
}

function updateImpedance(isAblating, currentForce, currentAI) {
    // Base impedance around 110-130 Ω
    let targetImp = 120 + (Math.random() - 0.5) * 4;

    if (isAblating && currentForce > 5) {
        // Impedance drops during effective ablation
        const dropAmount = Math.min(20, (currentAI / 500) * 20);
        targetImp = 120 - dropAmount;

        // Add some noise based on force stability
        targetImp += (Math.random() - 0.5) * (50 - Math.min(40, currentForce)) * 0.2;
    }

    // Smooth transition
    const currentImp = impData[impData.length - 1];
    const newImp = currentImp + (targetImp - currentImp) * 0.15;

    impData.push(newImp);
    impData.shift();

    // Update display
    const impValueEl = document.getElementById('impedance-value');
    if (impValueEl) {
        impValueEl.textContent = `${newImp.toFixed(1)} Ω`;

        // Color based on drop
        if (isAblating && newImp < 110) {
            impValueEl.style.color = 'var(--success)';
        } else {
            impValueEl.style.color = 'var(--primary)';
        }
    }
}

function updateEGM(isAblating, currentAI) {
    // EGM shows pulmonary vein potentials
    // Amplitude decreases as isolation progresses

    // Calculate isolation based on lesion progress
    const stats = GameState.lesionStats;
    const totalLesions = stats.excellent + stats.good + stats.fair + stats.poor;
    isolationProgress = Math.min(1, totalLesions / 20);

    // Base amplitude (decreases with isolation)
    let amplitude = 1.0 - isolationProgress * 0.8;

    // During ablation, signal becomes attenuated faster
    if (isAblating && currentAI > 300) {
        amplitude *= Math.max(0.1, 1.0 - (currentAI - 300) / 400);
    }

    // Generate EGM waveform
    egmPhase += 0.15;

    // Create realistic EGM morphology
    // Sharp deflection followed by slower recovery
    const baseSignal = Math.sin(egmPhase);
    const sharpComponent = Math.sin(egmPhase * 3) * 0.3;
    const noiseComponent = (Math.random() - 0.5) * 0.1;

    const value = (baseSignal + sharpComponent + noiseComponent) * 25 * amplitude;

    egmData.push(value);
    egmData.shift();

    // Update EGM status indicator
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
}

function drawGraphs() {
    if (impCtx) {
        drawImpedanceGraph();
    }
    if (egmCtx) {
        drawEGMGraph();
    }
}

function drawImpedanceGraph() {
    const width = impCanvas.width;
    const height = impCanvas.height;

    impCtx.clearRect(0, 0, width, height);

    // Draw grid lines
    impCtx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    impCtx.lineWidth = 1;
    for (let y = 10; y < height; y += 10) {
        impCtx.beginPath();
        impCtx.moveTo(0, y);
        impCtx.lineTo(width, y);
        impCtx.stroke();
    }

    // Draw impedance line
    impCtx.strokeStyle = '#00f2ff';
    impCtx.lineWidth = 2;
    impCtx.beginPath();

    for (let i = 0; i < impData.length; i++) {
        const x = (i / (impData.length - 1)) * width;
        // Scale: 100-140 Ω maps to height
        const y = height - ((impData[i] - 95) / 50) * height;

        if (i === 0) {
            impCtx.moveTo(x, y);
        } else {
            impCtx.lineTo(x, y);
        }
    }

    impCtx.stroke();

    // Add glow effect
    impCtx.shadowColor = '#00f2ff';
    impCtx.shadowBlur = 5;
    impCtx.stroke();
    impCtx.shadowBlur = 0;
}

function drawEGMGraph() {
    const width = egmCanvas.width;
    const height = egmCanvas.height;

    egmCtx.clearRect(0, 0, width, height);

    // Draw centerline
    egmCtx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    egmCtx.lineWidth = 1;
    egmCtx.beginPath();
    egmCtx.moveTo(0, height / 2);
    egmCtx.lineTo(width, height / 2);
    egmCtx.stroke();

    // Draw EGM trace
    const color = isolationProgress > 0.8 ? '#00f2ff' : '#ffffff';
    egmCtx.strokeStyle = color;
    egmCtx.lineWidth = 1.5;
    egmCtx.beginPath();

    for (let i = 0; i < egmData.length; i++) {
        const x = (i / (egmData.length - 1)) * width;
        const y = height / 2 - egmData[i];

        if (i === 0) {
            egmCtx.moveTo(x, y);
        } else {
            egmCtx.lineTo(x, y);
        }
    }

    egmCtx.stroke();
}

export function resetSignals() {
    impData = new Array(60).fill(120);
    egmData = new Array(120).fill(0);
    egmPhase = 0;
    isolationProgress = 0;
}

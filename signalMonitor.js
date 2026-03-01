const impCanvas = document.getElementById('impedance-graph');
const impCtx = impCanvas?.getContext('2d');
const egmCanvas = document.getElementById('egm-graph');
const egmCtx = egmCanvas?.getContext('2d');

let impData = new Array(50).fill(120);
let egmData = new Array(100).fill(0);
let egmPhase = 0;

export function updateSignals(isAblating, currentForce, currentAI) {
    if (!impCtx || !egmCtx) return;

    // --- Impedance Logic ---
    // Normally 120, drops by 5-15 during ablation
    let targetImp = 120;
    if (isAblating && currentForce > 5) {
        targetImp = 120 - Math.min(15, (currentAI / 500) * 15);
    }
    const currentImp = impData[impData.length - 1] + (targetImp - impData[impData.length - 1]) * 0.1;
    impData.push(currentImp);
    impData.shift();

    document.getElementById('impedance-value').innerText = `${currentImp.toFixed(1)} Ω`;

    // --- EGM Logic ---
    // Sine wave that attenuates during ablation
    let amplitude = 1.0;
    if (isAblating && currentForce > 5) {
        amplitude = Math.max(0.1, 1.0 - (currentAI / 550));
    }
    egmPhase += 0.2;
    const nextVal = Math.sin(egmPhase) * 30 * amplitude + (Math.random() - 0.5) * 2;
    egmData.push(nextVal);
    egmData.shift();

    drawGraphs();
}

function drawGraphs() {
    // Draw Impedance
    impCtx.clearRect(0, 0, impCanvas.width, impCanvas.height);
    impCtx.strokeStyle = '#00f2ff';
    impCtx.lineWidth = 2;
    impCtx.beginPath();
    for (let i = 0; i < impData.length; i++) {
        const x = (i / (impData.length - 1)) * impCanvas.width;
        const y = impCanvas.height - (impData[i] - 100) * 2; // scale 100-130
        if (i === 0) impCtx.moveTo(x, y);
        else impCtx.lineTo(x, y);
    }
    impCtx.stroke();

    // Draw EGM
    egmCtx.clearRect(0, 0, egmCanvas.width, egmCanvas.height);
    egmCtx.strokeStyle = '#ffffff';
    egmCtx.lineWidth = 1.5;
    egmCtx.beginPath();
    for (let i = 0; i < egmData.length; i++) {
        const x = (i / (egmData.length - 1)) * egmCanvas.width;
        const y = egmCanvas.height / 2 + egmData[i];
        if (i === 0) egmCtx.moveTo(x, y);
        else egmCtx.lineTo(x, y);
    }
    egmCtx.stroke();
}

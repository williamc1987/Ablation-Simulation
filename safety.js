let dangerCounter = 0;
const DANGER_THRESHOLD = 180; // roughly 3 seconds at 60fps

export function checkSafety(catheterPos, esophagus, isActive = true) {
    const warningEl = document.getElementById("warning");
    const stabilityEl = document.getElementById("stability");

    if (!isActive) {
        dangerCounter = Math.max(0, dangerCounter - 2);
        if (dangerCounter === 0) {
            warningEl.classList.remove("active");
        }
        updateStability(stabilityEl);
        return;
    }

    // Simple distance check to esophagus cylinder
    // Esophagus is at (-1.8, 0, -0.5)
    const dx = catheterPos.x - (-1.8);
    const dz = catheterPos.z - (-0.5);
    const distToAxis = Math.sqrt(dx * dx + dz * dz);

    if (distToAxis < 0.6) {
        dangerCounter += 2;
        warningEl.classList.add("active");
        warningEl.innerText = "⚠️ ESOPHAGEAL OVERHEATING";

        // Visual feedback (screen flash could be added here)
        document.body.style.backgroundColor = `rgba(${dangerCounter}, 0, 0, 1)`;
    } else {
        dangerCounter = Math.max(0, dangerCounter - 1);
        if (dangerCounter < 50) {
            warningEl.classList.remove("active");
            document.body.style.backgroundColor = "transparent";
        }
    }

    updateStability(stabilityEl);

    if (dangerCounter > DANGER_THRESHOLD) {
        triggerSteamPop();
    }
}

function updateStability(el) {
    const stability = Math.max(0, 100 - (dangerCounter / DANGER_THRESHOLD) * 100);
    el.innerText = `${Math.round(stability)}%`;

    if (stability < 30) el.style.color = "#ff4d4d";
    else if (stability < 70) el.style.color = "#ffdd00";
    else el.style.color = "#00f2ff";
}

function triggerSteamPop() {
    // Disable RF logic
    dangerCounter = -99999;

    const overlay = document.createElement("div");
    overlay.style.position = "fixed";
    overlay.style.inset = "0";
    overlay.style.background = "white";
    overlay.style.zIndex = "1000";
    overlay.style.display = "flex";
    overlay.style.alignItems = "center";
    overlay.style.justifyContent = "center";
    overlay.style.color = "black";
    overlay.style.flexDirection = "column";
    overlay.style.fontFamily = "Outfit, sans-serif";

    overlay.innerHTML = `
    <h1 style="font-size: 80px; margin: 0;">💥 BOOM</h1>
    <h2 style="font-size: 32px;">STEAM POP DETECTED</h2>
    <p>Procedural failure. Patient safety compromised.</p>
    <button onclick="location.reload()" style="margin-top: 20px; padding: 12px 24px; font-family: inherit; cursor: pointer; background: black; color: white; border: none; border-radius: 8px;">RETRY PROCEDURE</button>
  `;

    document.body.appendChild(overlay);
}

let currentScore = 0;

export function addScore(value) {
    currentScore += Math.round(value);

    const scoreEl = document.getElementById("score");
    if (scoreEl) {
        scoreEl.innerText = currentScore.toLocaleString();

        // Tiny animation
        scoreEl.style.transform = "scale(1.1)";
        setTimeout(() => {
            scoreEl.style.transform = "scale(1)";
        }, 100);
    }
}

export function getScore() {
    return currentScore;
}

// ============================================
// Feedback Module - Floating Score Popups
// ============================================

export function showFeedback(worldPosition, quality, score, camera, renderer) {
    const container = document.getElementById('feedback-container');
    if (!container) return;

    // Convert 3D world position to 2D screen position
    const vector = worldPosition.clone();
    vector.project(camera);

    const x = (vector.x * 0.5 + 0.5) * renderer.domElement.clientWidth;
    const y = (-vector.y * 0.5 + 0.5) * renderer.domElement.clientHeight;

    // Create feedback popup
    const popup = document.createElement('div');
    popup.className = `feedback-popup ${quality}`;
    popup.style.left = `${x}px`;
    popup.style.top = `${y}px`;

    // Content based on quality
    const labels = {
        excellent: '⭐ EXCELLENT',
        good: '✓ GOOD',
        fair: '○ FAIR',
        poor: '✗ POOR'
    };

    popup.innerHTML = `${labels[quality]}<br>+${score}`;

    container.appendChild(popup);

    // Remove after animation
    setTimeout(() => {
        popup.remove();
    }, 1000);
}

export function showBonusFeedback(message, x, y) {
    const container = document.getElementById('feedback-container');
    if (!container) return;

    const popup = document.createElement('div');
    popup.className = 'feedback-popup bonus';
    popup.style.left = `${x}px`;
    popup.style.top = `${y}px`;
    popup.textContent = message;

    container.appendChild(popup);

    setTimeout(() => {
        popup.remove();
    }, 1500);
}

export const GameState = {
    score: 0,
    isPaused: false,
    isGameOver: false,
    difficulty: 'standard'
};

export function setGameOver(val) {
    GameState.isGameOver = val;
}

const canvas = document.getElementById("game-canvas");
const context = canvas.getContext("2d");

const GameState = Object.freeze({
  TITLE: "TITLE",
  PLAYING: "PLAYING",
});

const ROWS = 20;
const COLS = 20;

function createGrid(rows, cols) {
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => ({
      row,
      col,
      value: 0,
      isStart: false,
      isGoal: false,
      visited: false,
    })),
  );
}

const grid = createGrid(ROWS, COLS);
let gameState = GameState.TITLE;
let previousFrameTime = null;

function resizeCanvas() {
  const { width, height } = canvas.getBoundingClientRect();
  const pixelRatio = window.devicePixelRatio || 1;

  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}

function update(dt) {
  switch (gameState) {
    case GameState.TITLE:
      break;
    case GameState.PLAYING:
      break;
  }
}

function render() {
  const { width, height } = canvas.getBoundingClientRect();
  context.clearRect(0, 0, width, height);
}

function gameLoop(timestamp) {
  const dt = previousFrameTime === null ? 0 : (timestamp - previousFrameTime) / 1000;
  previousFrameTime = timestamp;

  update(dt);
  render();
  window.requestAnimationFrame(gameLoop);
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
window.requestAnimationFrame(gameLoop);

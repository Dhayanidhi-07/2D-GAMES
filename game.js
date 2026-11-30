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
grid[0][0].isStart = true;
grid[ROWS - 1][COLS - 1].isGoal = true;

let gameState = GameState.TITLE;
let previousFrameTime = null;
let portalAngle = 0;

function resizeCanvas() {
  const { width, height } = canvas.getBoundingClientRect();
  const pixelRatio = window.devicePixelRatio || 1;

  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}

function update(dt) {
  portalAngle = (portalAngle + dt * 1.8) % (Math.PI * 2);

  switch (gameState) {
    case GameState.TITLE:
      break;
    case GameState.PLAYING:
      break;
  }
}

function drawRoundedRect(x, y, width, height, radius) {
  const cornerRadius = Math.min(radius, width / 2, height / 2);

  context.beginPath();
  context.moveTo(x + cornerRadius, y);
  context.arcTo(x + width, y, x + width, y + height, cornerRadius);
  context.arcTo(x + width, y + height, x, y + height, cornerRadius);
  context.arcTo(x, y + height, x, y, cornerRadius);
  context.arcTo(x, y, x + width, y, cornerRadius);
  context.closePath();
}

function drawTile(tile, x, y, size) {
  const centerX = x + size / 2;
  const centerY = y + size / 2;
  const radius = Math.max(1, size * 0.18);

  if (tile.isStart) {
    context.fillStyle = "#167c70";
  } else if (tile.isGoal) {
    context.fillStyle = "#492b68";
  } else {
    context.fillStyle = "#222a38";
  }

  drawRoundedRect(x, y, size, size, radius);
  context.fill();

  context.lineWidth = Math.max(1, size * 0.035);
  context.strokeStyle = tile.isStart
    ? "#54dfb2"
    : tile.isGoal
      ? "#b987ff"
      : "#30394a";
  context.stroke();

  if (tile.isStart) {
    context.beginPath();
    context.arc(centerX, centerY, size * 0.27, 0, Math.PI * 2);
    context.strokeStyle = "#a0ffe0";
    context.lineWidth = Math.max(1, size * 0.07);
    context.stroke();
  }

  if (tile.isGoal) {
    context.save();
    context.translate(centerX, centerY);
    context.rotate(portalAngle);
    context.beginPath();
    context.arc(0, 0, size * 0.31, 0.15, Math.PI * 0.85);
    context.arc(0, 0, size * 0.31, Math.PI + 0.15, Math.PI * 1.85);
    context.strokeStyle = "#e5c4ff";
    context.lineWidth = Math.max(1, size * 0.09);
    context.lineCap = "round";
    context.stroke();
    context.restore();
  }

  context.fillStyle = tile.isStart || tile.isGoal ? "#ffffff" : "#c2cada";
  context.font = `600 ${Math.max(4, Math.min(18, size * 0.52))}px system-ui, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(String(tile.value), centerX, centerY);
}

function render() {
  const { width, height } = canvas.getBoundingClientRect();
  const gap = Math.min(4, Math.max(1, Math.floor(Math.min(width, height) * 0.006)));
  const padding = Math.min(24, Math.min(width, height) * 0.04);
  const cellSize = Math.max(
    0,
    Math.min(
      (width - padding * 2 - gap * (COLS - 1)) / COLS,
      (height - padding * 2 - gap * (ROWS - 1)) / ROWS,
    ),
  );
  const gridWidth = cellSize * COLS + gap * (COLS - 1);
  const gridHeight = cellSize * ROWS + gap * (ROWS - 1);
  const left = (width - gridWidth) / 2;
  const top = (height - gridHeight) / 2;

  context.fillStyle = "#151923";
  context.clearRect(0, 0, width, height);
  context.fillRect(0, 0, width, height);

  for (const row of grid) {
    for (const tile of row) {
      const x = left + tile.col * (cellSize + gap);
      const y = top + tile.row * (cellSize + gap);
      drawTile(tile, x, y, cellSize);
    }
  }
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

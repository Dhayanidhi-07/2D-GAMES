const canvas = document.getElementById("game-canvas");
const context = canvas.getContext("2d");

const GameState = Object.freeze({
  TITLE: "TITLE",
  PLAYING: "PLAYING",
});

const ROWS = 20;
const COLS = 20;

const Rule = Object.freeze({
  EVEN: "EVEN",
  ODD: "ODD",
  MULTIPLES_OF_3: "MULTIPLES_OF_3",
  PRIME: "PRIME",
  GT_5_AND_LT_10: "GT_5_AND_LT_10",
});

const rulePredicates = Object.freeze({
  [Rule.EVEN]: (value) => Number.isInteger(value) && value % 2 === 0,
  [Rule.ODD]: (value) => Number.isInteger(value) && Math.abs(value % 2) === 1,
  [Rule.MULTIPLES_OF_3]: (value) => Number.isInteger(value) && value % 3 === 0,
  [Rule.PRIME]: (value) => {
    if (!Number.isInteger(value) || value < 2) {
      return false;
    }

    for (let divisor = 2; divisor * divisor <= value; divisor += 1) {
      if (value % divisor === 0) {
        return false;
      }
    }

    return true;
  },
  [Rule.GT_5_AND_LT_10]: (value) => value > 5 && value < 10,
});

function evaluateRule(value, rule) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError("Rule values must be finite numbers.");
  }

  if (!Object.prototype.hasOwnProperty.call(rulePredicates, rule)) {
    throw new RangeError(`Unknown rule: ${rule}`);
  }

  return rulePredicates[rule](value);
}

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

const MOVE_DURATION = 0.16;
const player = {
  row: 0,
  col: 0,
  fromRow: 0,
  fromCol: 0,
  toRow: 0,
  toCol: 0,
  progress: 1,
};

let gameState = GameState.TITLE;
let previousFrameTime = null;
let portalAngle = 0;
let queuedMove = null;

function resizeCanvas() {
  const { width, height } = canvas.getBoundingClientRect();
  const pixelRatio = window.devicePixelRatio || 1;

  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}

function update(dt) {
  portalAngle = (portalAngle + dt * 1.8) % (Math.PI * 2);

  if (player.progress < 1) {
    player.progress = Math.min(1, player.progress + dt / MOVE_DURATION);

    if (player.progress === 1 && queuedMove !== null) {
      const { rowDelta, colDelta } = queuedMove;
      queuedMove = null;
      startPlayerMove(player.row + rowDelta, player.col + colDelta);
    }
  }

  switch (gameState) {
    case GameState.TITLE:
      break;
    case GameState.PLAYING:
      break;
  }
}

function startPlayerMove(row, col) {
  player.fromRow = player.row;
  player.fromCol = player.col;
  player.toRow = row;
  player.toCol = col;
  player.row = row;
  player.col = col;
  player.progress = 0;
  gameState = GameState.PLAYING;
}

function requestPlayerMove(rowDelta, colDelta) {
  if (Math.abs(rowDelta) + Math.abs(colDelta) !== 1) {
    return;
  }

  const nextRow = player.row + rowDelta;
  const nextCol = player.col + colDelta;
  if (nextRow < 0 || nextRow >= ROWS || nextCol < 0 || nextCol >= COLS) {
    return;
  }

  if (player.progress < 1) {
    queuedMove = { rowDelta, colDelta };
    return;
  }

  startPlayerMove(nextRow, nextCol);
}

function handleKeyDown(event) {
  const directions = {
    w: [-1, 0],
    arrowup: [-1, 0],
    s: [1, 0],
    arrowdown: [1, 0],
    a: [0, -1],
    arrowleft: [0, -1],
    d: [0, 1],
    arrowright: [0, 1],
  };
  const direction = directions[event.key.toLowerCase()];

  if (direction) {
    event.preventDefault();
    requestPlayerMove(direction[0], direction[1]);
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

function getGridLayout(width, height) {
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

  return { gap, cellSize, left, top };
}

function drawPlayer(cellSize, gap, left, top) {
  const row = player.fromRow + (player.toRow - player.fromRow) * player.progress;
  const col = player.fromCol + (player.toCol - player.fromCol) * player.progress;
  const centerX = left + col * (cellSize + gap) + cellSize / 2;
  const centerY = top + row * (cellSize + gap) + cellSize / 2;
  const radius = cellSize * 0.3;

  context.beginPath();
  context.arc(centerX, centerY, radius, 0, Math.PI * 2);
  context.fillStyle = "#ffd166";
  context.fill();
  context.lineWidth = Math.max(1, cellSize * 0.07);
  context.strokeStyle = "#fff2c4";
  context.stroke();
}

function handlePointerDown(event) {
  if (event.button !== 0) {
    return;
  }

  const bounds = canvas.getBoundingClientRect();
  const { gap, cellSize, left, top } = getGridLayout(bounds.width, bounds.height);
  const localX = event.clientX - bounds.left - left;
  const localY = event.clientY - bounds.top - top;
  const stride = cellSize + gap;
  const col = Math.floor(localX / stride);
  const row = Math.floor(localY / stride);

  if (
    row < 0 || row >= ROWS || col < 0 || col >= COLS ||
    localX - col * stride >= cellSize || localY - row * stride >= cellSize
  ) {
    return;
  }

  requestPlayerMove(row - player.row, col - player.col);
}

function render() {
  const { width, height } = canvas.getBoundingClientRect();
  const { gap, cellSize, left, top } = getGridLayout(width, height);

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

  drawPlayer(cellSize, gap, left, top);
}

function gameLoop(timestamp) {
  const dt = previousFrameTime === null ? 0 : (timestamp - previousFrameTime) / 1000;
  previousFrameTime = timestamp;

  update(dt);
  render();
  window.requestAnimationFrame(gameLoop);
}

window.addEventListener("keydown", handleKeyDown);
canvas.addEventListener("pointerdown", handlePointerDown);
window.addEventListener("resize", resizeCanvas);
resizeCanvas();
window.requestAnimationFrame(gameLoop);

const canvas = document.getElementById("game-canvas");
const context = canvas.getContext("2d");

const GameState = Object.freeze({
  TITLE: "TITLE",
  PLAYING: "PLAYING",
  GAME_OVER: "GAME_OVER",
  LEVEL_CLEAR: "LEVEL_CLEAR",
});

const GRID_SEED = 0x2d6a4e;

const Rule = Object.freeze({
  EVEN: "EVEN",
  ODD: "ODD",
  MULTIPLES_OF_3: "MULTIPLES_OF_3",
  MULTIPLES_OF_4: "MULTIPLES_OF_4",
  PRIME: "PRIME",
  PERFECT_SQUARE: "PERFECT_SQUARE",
  GT_5_AND_LT_10: "GT_5_AND_LT_10",
  GT_10: "GT_10",
});

const LEVEL_CONFIGS = Object.freeze([
  Object.freeze({
    number: 1,
    rows: 5,
    cols: 5,
    rules: Object.freeze([Rule.EVEN, Rule.ODD]),
    movesPerRuleShift: 2,
    tutorial: true,
  }),
  Object.freeze({
    number: 2,
    rows: 6,
    cols: 6,
    rules: Object.freeze([
      Rule.PRIME,
      Rule.MULTIPLES_OF_3,
      Rule.GT_5_AND_LT_10,
    ]),
    movesPerRuleShift: 3,
    tutorial: false,
  }),
  Object.freeze({
    number: 3,
    rows: 7,
    cols: 7,
    rules: Object.freeze([
      Rule.PERFECT_SQUARE,
      Rule.PRIME,
      Rule.EVEN,
    ]),
    movesPerRuleShift: 2,
    tutorial: false,
  }),
  Object.freeze({
    number: 4,
    rows: 8,
    cols: 8,
    rules: Object.freeze([
      Rule.ODD,
      Rule.PRIME,
      Rule.MULTIPLES_OF_3,
      Rule.GT_5_AND_LT_10,
    ]),
    movesPerRuleShift: 1,
    tutorial: false,
  }),
  Object.freeze({
    number: 5,
    rows: 7,
    cols: 7,
    rules: Object.freeze([
      Rule.PRIME,
      Rule.MULTIPLES_OF_4,
      Rule.ODD,
      Rule.GT_10,
    ]),
    movesPerRuleShift: 1,
    tutorial: false,
  }),
]);
let LEVEL_CONFIG = LEVEL_CONFIGS[0];
let ROWS = LEVEL_CONFIG.rows;
let COLS = LEVEL_CONFIG.cols;
let RULE_CYCLE = LEVEL_CONFIG.rules;
const RULE_LABELS = Object.freeze({
  [Rule.EVEN]: "EVEN",
  [Rule.ODD]: "ODD",
  [Rule.MULTIPLES_OF_3]: "MULTIPLES OF 3",
  [Rule.MULTIPLES_OF_4]: "MULTIPLES OF 4",
  [Rule.PRIME]: "PRIME",
  [Rule.PERFECT_SQUARE]: "PERFECT SQUARE",
  [Rule.GT_5_AND_LT_10]: ">5 AND <10",
  [Rule.GT_10]: ">10",
});
let MOVES_PER_RULE_SHIFT = LEVEL_CONFIG.movesPerRuleShift;
const HUD_HEIGHT = 110;
const TUTORIAL_TIP_HEIGHT = 54;
const TUTORIAL_TIP_GAP = 8;
const STARTING_LIVES = 3;
const INVALID_FLASH_DURATION = 0.24;
const INVALID_SHAKE_DURATION = 0.28;

const rulePredicates = Object.freeze({
  [Rule.EVEN]: (value) => Number.isInteger(value) && value % 2 === 0,
  [Rule.ODD]: (value) => Number.isInteger(value) && Math.abs(value % 2) === 1,
  [Rule.MULTIPLES_OF_3]: (value) => Number.isInteger(value) && value % 3 === 0,
  [Rule.MULTIPLES_OF_4]: (value) => Number.isInteger(value) && value % 4 === 0,
  [Rule.PERFECT_SQUARE]: (value) => {
    if (!Number.isInteger(value) || value < 0) {
      return false;
    }
    const root = Math.sqrt(value);
    return Number.isInteger(root) && [1, 4, 9, 16, 25].includes(value);
  },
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
  [Rule.GT_10]: (value) => Number.isInteger(value) && value > 10,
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

function createSeededRandom(seed) {
  let state = seed >>> 0;

  return function nextRandom() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function createMonotonePath(rows, cols, random) {
  if (rows < 1 || cols < 1) {
    throw new RangeError("A solvable grid must have at least one row and column.");
  }

  const path = [{ row: 0, col: 0 }];
  let row = 0;
  let col = 0;

  while (row < rows - 1 || col < cols - 1) {
    const canMoveDown = row < rows - 1;
    const canMoveRight = col < cols - 1;

    if (canMoveDown && (!canMoveRight || random() < 0.5)) {
      row += 1;
    } else {
      col += 1;
    }

    path.push({ row, col });
  }

  return path;
}

function pickValueForRule(rule, random) {
  const validValues = Array.from({ length: 26 }, (_, value) => value)
    .filter((value) => evaluateRule(value, rule));

  if (validValues.length === 0) {
    throw new RangeError(`Rule ${rule} has no valid tile values.`);
  }

  return validValues[Math.floor(random() * validValues.length)];
}

function seedSolvableGrid(grid, rules, movesPerRuleShift, seed) {
  if (rules.length === 0 || movesPerRuleShift < 1) {
    throw new RangeError("A solvable grid requires rules and a positive shift interval.");
  }

  const rows = grid.length;
  const cols = rows > 0 ? grid[0].length : 0;
  const random = createSeededRandom(seed);
  const path = createMonotonePath(rows, cols, random);
  const pathTiles = new Set();

  path.forEach(({ row, col }, pathIndex) => {
    const moveIndex = Math.max(0, pathIndex - 1);
    const ruleIndex = Math.floor(moveIndex / movesPerRuleShift) % rules.length;
    const tile = grid[row][col];
    tile.value = pickValueForRule(rules[ruleIndex], random);
    pathTiles.add(`${row},${col}`);
  });

  for (const row of grid) {
    for (const tile of row) {
      if (!pathTiles.has(`${tile.row},${tile.col}`)) {
        tile.value = Math.floor(random() * 26);
      }
    }
  }

  return path;
}

function verifyHazardSolvable(grid, path, rows, cols, rules, movesPerRuleShift, levelNumber) {
  let row = 0;
  let col = 0;
  let hazardRowPositions = levelNumber === 5
    ? [rows - 1, 0]
    : levelNumber >= 3
      ? [rows - 1, Math.floor(rows / 2)]
      : [rows - 1];
  let hazardColPositions = levelNumber === 5
    ? [cols - 1, 0]
    : [cols - 1];

  for (let pathIndex = 1; pathIndex < path.length; pathIndex += 1) {
    const target = path[pathIndex];
    let passes = 0;
    while (
      hazardRowPositions.includes(target.row) ||
      hazardColPositions.includes(target.col)
    ) {
      hazardRowPositions = hazardRowPositions.map((hazardRowPosition) => (
        (hazardRowPosition + 1) % rows
      ));
      hazardColPositions = hazardColPositions.map((hazardColPosition) => (
        (hazardColPosition - 1 + cols) % cols
      ));
      passes += 1;
      if (passes > rows + cols) {
        return false;
      }
    }

    const moveIndex = pathIndex - 1;
    const ruleIndex = Math.floor(moveIndex / movesPerRuleShift) % rules.length;
    if (!evaluateRule(grid[target.row][target.col].value, rules[ruleIndex])) {
      return false;
    }

    row = target.row;
    col = target.col;
    hazardRowPositions = hazardRowPositions.map((hazardRowPosition) => (
      (hazardRowPosition + 1) % rows
    ));
    hazardColPositions = hazardColPositions.map((hazardColPosition) => (
      (hazardColPosition - 1 + cols) % cols
    ));
  }

  return row === rows - 1 && col === cols - 1;
}

function createGrid(rows, cols) {
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => ({
      row,
      col,
      value: 0,
      isStart: false,
      isGoal: false,
      isKey: false,
      visited: false,
    })),
  );
}

let grid;
let guaranteedPath;
let visitedPath = [];
let particles = [];
const MAX_PARTICLES = 220;
let keyCollected = false;
let keyTile = null;

function placeLevelKey(config) {
  if (config.number !== 4 && config.number !== 5) {
    keyCollected = false;
    keyTile = null;
    return;
  }

  const keyPathIndex = Math.max(1, Math.floor(guaranteedPath.length * 0.55));
  const keyPosition = guaranteedPath[Math.min(keyPathIndex, guaranteedPath.length - 2)];
  const tile = grid[keyPosition.row][keyPosition.col];
  tile.isKey = true;
  keyCollected = false;
  keyTile = { row: tile.row, col: tile.col };
}

function loadLevel(config) {
  LEVEL_CONFIG = config;
  ROWS = config.rows;
  COLS = config.cols;
  RULE_CYCLE = config.rules;
  MOVES_PER_RULE_SHIFT = config.movesPerRuleShift;
  grid = createGrid(ROWS, COLS);
  grid[0][0].isStart = true;
  grid[0][0].visited = true;
  grid[ROWS - 1][COLS - 1].isGoal = true;
  visitedPath = [{ row: 0, col: 0 }];
  hazardRow = ROWS - 1;
  hazardCol = COLS - 1;
  hazardRows = config.number === 3
    ? [ROWS - 1, Math.floor(ROWS / 2)]
    : config.number === 5
      ? [ROWS - 1, 0]
      : config.number === 4
        ? [ROWS - 1, 0]
        : [ROWS - 1];
  hazardCols = config.number === 5
    ? [COLS - 1, 0]
    : [COLS - 1];
  let generatedSeed = GRID_SEED + config.number;
  guaranteedPath = seedSolvableGrid(grid, RULE_CYCLE, MOVES_PER_RULE_SHIFT, generatedSeed);
  placeLevelKey(config);

  if (config.number >= 2) {
    for (let attempt = 0; attempt < 32 &&
      !verifyHazardSolvable(grid, guaranteedPath, ROWS, COLS, RULE_CYCLE, MOVES_PER_RULE_SHIFT, config.number);
      attempt += 1) {
      generatedSeed = GRID_SEED + config.number + attempt + 1;
      grid = createGrid(ROWS, COLS);
      grid[0][0].isStart = true;
      grid[0][0].visited = true;
      grid[ROWS - 1][COLS - 1].isGoal = true;
      guaranteedPath = seedSolvableGrid(grid, RULE_CYCLE, MOVES_PER_RULE_SHIFT, generatedSeed);
      placeLevelKey(config);
    }

    if (!verifyHazardSolvable(grid, guaranteedPath, ROWS, COLS, RULE_CYCLE, MOVES_PER_RULE_SHIFT, config.number)) {
      throw new RangeError(`Unable to generate a hazard-solvable Level ${config.number} board.`);
    }
  }
}

let activeRuleIndex = 0;
let movesSinceRuleShift = 0;
let score = 0;
let lives = STARTING_LIVES;
let level = LEVEL_CONFIG.number;
let elapsedSeconds = 0;
let validMoveCount = 0;
let invalidMoveCount = 0;
let completionStats = null;
let campaignStats = {
  totalTime: 0,
  validMoves: 0,
  invalidMoves: 0,
  completedLevels: 0,
  completedStageNumbers: [],
  completedStageNumbers: [],
};
let tutorialTipVisible = LEVEL_CONFIG.tutorial;
let hazardRow = 0;
let hazardCol = 0;
let hazardRows = [];
let hazardCols = [];
const moveHistory = [];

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
let hazardPulseTime = 0;
let audioContext = null;
let masterGain = null;
let audioResumePromise = null;
let audioMuted = false;
let audioUnavailable = false;
let queuedMove = null;
let invalidFlashTimer = 0;
let invalidShakeTimer = 0;
let invalidShakeDirection = { x: 0, y: 0 };
let inputCooldownUntil = 0;
let touchGesture = null;
const INPUT_COOLDOWN_MS = 170;
const SWIPE_THRESHOLD_PX = 24;

loadLevel(LEVEL_CONFIG);

function captureGameState() {
  const visitedTiles = [];
  for (const row of grid) {
    for (const tile of row) {
      if (tile.visited) {
        visitedTiles.push(tile.row * COLS + tile.col);
      }
    }
  }

  return {
    player: { ...player },
    activeRuleIndex,
    movesSinceRuleShift,
    score,
    lives,
    level,
    elapsedSeconds,
    validMoveCount,
    invalidMoveCount,
    completionStats,
    campaignStats: {
      totalTime: campaignStats.totalTime,
      validMoves: campaignStats.validMoves,
      invalidMoves: campaignStats.invalidMoves,
      completedLevels: campaignStats.completedLevels,
      completedStageNumbers: [...campaignStats.completedStageNumbers],
    },
    hazardRow,
    hazardCol,
    hazardRows: [...hazardRows],
    hazardCols: [...hazardCols],
    gameState,
    visitedTiles,
    visitedPath: visitedPath.map((tile) => ({ ...tile })),
    keyCollected,
    keyTile: keyTile === null ? null : { ...keyTile },
  };
}

function restoreGameState(snapshot) {
  Object.assign(player, snapshot.player);
  activeRuleIndex = snapshot.activeRuleIndex;
  movesSinceRuleShift = snapshot.movesSinceRuleShift;
  score = snapshot.score;
  lives = snapshot.lives;
  level = snapshot.level;
  elapsedSeconds = snapshot.elapsedSeconds;
  validMoveCount = snapshot.validMoveCount;
  invalidMoveCount = snapshot.invalidMoveCount;
  completionStats = snapshot.completionStats;
  campaignStats = {
    totalTime: snapshot.campaignStats.totalTime,
    validMoves: snapshot.campaignStats.validMoves,
    invalidMoves: snapshot.campaignStats.invalidMoves,
    completedLevels: snapshot.campaignStats.completedLevels,
    completedStageNumbers: Array.isArray(snapshot.campaignStats.completedStageNumbers)
      ? [...snapshot.campaignStats.completedStageNumbers]
      : [],
    completedStageNumbers: [...snapshot.campaignStats.completedStageNumbers],
  };
  hazardRow = snapshot.hazardRow;
  hazardCol = snapshot.hazardCol;
  hazardRows = Array.isArray(snapshot.hazardRows)
    ? [...snapshot.hazardRows]
    : [hazardRow];
  hazardCols = Array.isArray(snapshot.hazardCols)
    ? [...snapshot.hazardCols]
    : [hazardCol];
  gameState = snapshot.gameState;
  queuedMove = null;
  invalidFlashTimer = 0;
  invalidShakeTimer = 0;
  invalidShakeDirection = { x: 0, y: 0 };
  inputCooldownUntil = 0;

  const visitedTiles = new Set(snapshot.visitedTiles);
  keyCollected = snapshot.keyCollected;
  keyTile = snapshot.keyTile === null ? null : { ...snapshot.keyTile };
  visitedPath = snapshot.visitedPath.map((tile) => ({ ...tile }));
  particles = [];
  for (const row of grid) {
    for (const tile of row) {
      tile.visited = visitedTiles.has(tile.row * COLS + tile.col);
      tile.isKey = keyTile !== null &&
        tile.row === keyTile.row &&
        tile.col === keyTile.col &&
        !keyCollected;
    }
  }
}

function undoMove() {
  const previousState = moveHistory.pop();
  if (previousState) {
    inputCooldownUntil = (typeof performance === "undefined" ? Date.now() : performance.now()) + 140;
    playUndoSound();
    restoreGameState(previousState);
  }
}

function startLevel(config, resetRunStats) {
  loadLevel(config);
  moveHistory.length = 0;
  activeRuleIndex = 0;
  movesSinceRuleShift = 0;
  level = config.number;
  if (resetRunStats) {
    score = 0;
    lives = STARTING_LIVES;
  }
  elapsedSeconds = 0;
  validMoveCount = 0;
  invalidMoveCount = 0;
  completionStats = null;
  if (resetRunStats) {
    campaignStats = {
      totalTime: 0,
      validMoves: 0,
      invalidMoves: 0,
      completedLevels: 0,
      completedStageNumbers: [],
    };
  }
  tutorialTipVisible = config.tutorial;
  Object.assign(player, {
    row: 0,
    col: 0,
    fromRow: 0,
    fromCol: 0,
    toRow: 0,
    toCol: 0,
    progress: 1,
  });
  gameState = GameState.TITLE;
  queuedMove = null;
  touchGesture = null;
  inputCooldownUntil = 0;
  portalAngle = 0;
  hazardPulseTime = 0;
  particles = [];
  invalidFlashTimer = 0;
  invalidShakeTimer = 0;
  invalidShakeDirection = { x: 0, y: 0 };
}

function restartGame() {
  startLevel(LEVEL_CONFIG, true);
}

function startNextLevel() {
  const nextLevel = LEVEL_CONFIGS.find((config) => config.number === level + 1);
  if (nextLevel) {
    startLevel(nextLevel, false);
  } else {
    restartGame();
  }
}

function resizeCanvas() {
  const { width, height } = canvas.getBoundingClientRect();
  const pixelRatio = window.devicePixelRatio || 1;

  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}

function getAudioContext() {
  if (audioMuted || audioUnavailable) {
    return Promise.resolve(null);
  }

  if (audioContext === null) {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      audioUnavailable = true;
      console.warn("Web Audio API is unavailable; sound effects are disabled.");
      return Promise.resolve(null);
    }

    audioContext = new AudioContextConstructor();
    masterGain = audioContext.createGain();
    masterGain.gain.value = 0.42;
    masterGain.connect(audioContext.destination);
  }

  if (audioContext.state === "running") {
    return Promise.resolve(audioContext);
  }

  if (audioResumePromise === null) {
    audioResumePromise = audioContext.resume()
      .then(() => audioContext)
      .catch((error) => {
        audioUnavailable = true;
        console.error("Unable to resume Web Audio; sound effects are disabled.", error);
        return null;
      })
      .finally(() => {
        audioResumePromise = null;
      });
  }

  return audioResumePromise;
}

function withAudioContext(callback) {
  getAudioContext().then((audio) => {
    if (audio !== null && !audioMuted && !audioUnavailable) {
      callback(audio);
    }
  });
}

function unlockAudio() {
  withAudioContext(() => {});
}

function scheduleTone(audio, note, startTime) {
  const oscillator = audio.createOscillator();
  const envelope = audio.createGain();
  const duration = note.duration;
  const endTime = startTime + duration;

  oscillator.type = note.waveform || "sine";
  oscillator.frequency.setValueAtTime(note.frequency, startTime);
  if (note.endFrequency) {
    oscillator.frequency.exponentialRampToValueAtTime(note.endFrequency, endTime);
  }

  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(note.volume, startTime + Math.min(0.012, duration * 0.3));
  envelope.gain.exponentialRampToValueAtTime(0.0001, endTime);
  oscillator.connect(envelope);
  envelope.connect(masterGain);
  oscillator.onended = () => {
    oscillator.disconnect();
    envelope.disconnect();
  };
  oscillator.start(startTime);
  oscillator.stop(endTime + 0.01);
}

function playNotes(notes) {
  withAudioContext((audio) => {
    const startTime = audio.currentTime + 0.01;
    for (const note of notes) {
      scheduleTone(audio, note, startTime + (note.delay || 0));
    }
  });
}

function playStepSound() {
  playNotes([
    { frequency: 880, endFrequency: 1046, duration: 0.075, volume: 0.14 },
    { frequency: 1320, duration: 0.055, delay: 0.025, volume: 0.07 },
  ]);
}

function playRuleShiftSound() {
  const frequencies = [523.25, 659.25, 783.99, 1046.5];
  playNotes(frequencies.map((frequency, index) => ({
    frequency,
    duration: 0.12,
    delay: index * 0.075,
    volume: 0.09,
  })));
}

function playDamageSound() {
  playNotes([
    { frequency: 150, endFrequency: 72, duration: 0.24, waveform: "sawtooth", volume: 0.2 },
    { frequency: 93, endFrequency: 58, duration: 0.2, delay: 0.025, waveform: "triangle", volume: 0.13 },
  ]);
}

function playUndoSound() {
  playNotes([
    { frequency: 720, endFrequency: 190, duration: 0.2, waveform: "triangle", volume: 0.12 },
  ]);
}

function playVictorySound() {
  const frequencies = [523.25, 659.25, 783.99, 1046.5];
  playNotes(frequencies.map((frequency, index) => ({
    frequency,
    duration: index === frequencies.length - 1 ? 0.34 : 0.2,
    delay: index * 0.14,
    volume: 0.15,
  })));
}

function toggleAudioMute() {
  if (audioUnavailable) {
    return;
  }

  audioMuted = !audioMuted;
  if (masterGain !== null && audioContext !== null) {
    masterGain.gain.setTargetAtTime(audioMuted ? 0 : 0.42, audioContext.currentTime, 0.015);
  }
  if (!audioMuted) {
    unlockAudio();
  }
}

function spawnParticleBurst(row, col, kind) {
  const isHit = kind === "hit";
  const colors = isHit
    ? ["#ff4057", "#ff6878", "#ffc2c8"]
    : ["#70d6b3", "#ffd166", "#f4fff9"];
  const count = isHit ? 22 : 14;
  const baseSpeed = isHit ? 3.8 : 2.8;

  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = baseSpeed * (0.55 + Math.random() * 0.7);
    const lifetime = 0.35 + Math.random() * 0.2;
    particles.push({
      x: col + 0.5,
      y: row + 0.5,
      velocityX: Math.cos(angle) * speed,
      velocityY: Math.sin(angle) * speed,
      gravity: isHit ? 1.8 : 1.2,
      life: lifetime,
      lifetime,
      radius: 0.045 + Math.random() * 0.025,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }

  if (particles.length > MAX_PARTICLES) {
    particles.splice(0, particles.length - MAX_PARTICLES);
  }
}

function updateParticles(dt) {
  particles = particles.filter((particle) => {
    particle.life -= dt;
    particle.x += particle.velocityX * dt;
    particle.y += particle.velocityY * dt;
    particle.velocityY += particle.gravity * dt;
    return particle.life > 0;
  });
}

function update(dt) {
  portalAngle = (portalAngle + dt * 1.8) % (Math.PI * 2);
  hazardPulseTime += dt;
  updateParticles(dt);
  invalidFlashTimer = Math.max(0, invalidFlashTimer - dt);
  invalidShakeTimer = Math.max(0, invalidShakeTimer - dt);

  if (gameState === GameState.GAME_OVER || gameState === GameState.LEVEL_CLEAR) {
    return;
  }

  if (gameState === GameState.PLAYING) {
    elapsedSeconds += dt;
  }

  if (player.progress < 1) {
    player.progress = Math.min(1, player.progress + dt / MOVE_DURATION);

    if (player.progress === 1) {
      const arrivedTile = grid[player.toRow][player.toCol];
      const reachedGoal = player.row === ROWS - 1 && player.col === COLS - 1;
      arrivedTile.visited = true;
      if (arrivedTile.isKey && (level === 4 || level === 5) && !keyCollected) {
        keyCollected = true;
        arrivedTile.isKey = false;
        spawnParticleBurst(arrivedTile.row, arrivedTile.col, "step");
      }
      visitedPath.push({ row: arrivedTile.row, col: arrivedTile.col });
      score += 1;
      movesSinceRuleShift += 1;
      if (movesSinceRuleShift === MOVES_PER_RULE_SHIFT) {
        movesSinceRuleShift = 0;
        activeRuleIndex = (activeRuleIndex + 1) % RULE_CYCLE.length;
        if (!reachedGoal) {
          playRuleShiftSound();
        }
      }

      validMoveCount += 1;
      advanceHazards();
      if (reachedGoal) {
        completeLevel();
      } else if (queuedMove !== null) {
        const nextAction = queuedMove;
        queuedMove = null;
        if (nextAction.type === "pass") {
          passTurn();
        } else {
          requestPlayerMove(nextAction.rowDelta, nextAction.colDelta);
        }
      }
    }
  }

  switch (gameState) {
    case GameState.TITLE:
      break;
    case GameState.PLAYING:
      break;
  }
}

function getCampaignAccuracy(validMoves, invalidMoves) {
  const attempts = validMoves + invalidMoves;
  return attempts === 0 ? 100 : Math.round(validMoves / attempts * 100);
}

function getCampaignRank(accuracyPercent, totalTime) {
  if (accuracyPercent >= 95 && totalTime <= 180) {
    return "S";
  }
  if (accuracyPercent >= 85) {
    return "A";
  }
  if (accuracyPercent >= 70) {
    return "B";
  }
  return "C";
}

function completeLevel() {
  playVictorySound();
  const totalAttempts = validMoveCount + invalidMoveCount;
  const accuracy = totalAttempts === 0 ? 1 : validMoveCount / totalAttempts;
  const timeBonus = Math.max(0, Math.round(1000 - elapsedSeconds * 10));
  const accuracyBonus = Math.round(500 * accuracy);
  const totalBonus = timeBonus + accuracyBonus;

  score += totalBonus;
  campaignStats.totalTime += elapsedSeconds;
  campaignStats.validMoves += validMoveCount;
  campaignStats.invalidMoves += invalidMoveCount;
  if (!campaignStats.completedStageNumbers.includes(level)) {
    campaignStats.completedStageNumbers.push(level);
  }
  campaignStats.completedLevels = campaignStats.completedStageNumbers.length;

  const campaignAttempts = campaignStats.validMoves + campaignStats.invalidMoves;
  const campaignAccuracy = campaignAttempts === 0
    ? 100
    : Math.round(campaignStats.validMoves / campaignAttempts * 100);

  completionStats = {
    elapsedSeconds,
    accuracyPercent: Math.round(accuracy * 100),
    timeBonus,
    accuracyBonus,
    totalBonus,
    finalScore: score,
    campaignTotalTime: campaignStats.totalTime,
    campaignAccuracyPercent: campaignAccuracy,
    campaignRank: getCampaignRank(campaignAccuracy, campaignStats.totalTime),
  };
  queuedMove = null;
  gameState = GameState.LEVEL_CLEAR;
}

function startPlayerMove(row, col) {
  moveHistory.push(captureGameState());
  inputCooldownUntil = (typeof performance === "undefined" ? Date.now() : performance.now()) + INPUT_COOLDOWN_MS;
  playStepSound();
  spawnParticleBurst(row, col, "step");
  player.fromRow = player.row;
  player.fromCol = player.col;
  player.toRow = row;
  player.toCol = col;
  player.row = row;
  player.col = col;
  player.progress = 0;
  gameState = GameState.PLAYING;
}

function advanceHazards() {
  if (level < 2) {
    return;
  }

  hazardRow = (hazardRow + 1) % ROWS;
  hazardCol = (hazardCol - 1 + COLS) % COLS;
  hazardRows = hazardRows.map((row) => (row + 1) % ROWS);
  hazardCols = hazardCols.map((col) => (col - 1 + COLS) % COLS);
}

function isHazardCell(row, col) {
  return level >= 2 && (
    hazardRows.includes(row) ||
    row === hazardRow ||
    hazardCols.includes(col) ||
    col === hazardCol
  );
}

function passTurn() {
  if (level < 2 || gameState === GameState.GAME_OVER || gameState === GameState.LEVEL_CLEAR) {
    return;
  }

  const now = typeof performance === "undefined" ? Date.now() : performance.now();
  if (now < inputCooldownUntil) {
    return;
  }

  if (player.progress < 1) {
    queuedMove = { type: "pass" };
    return;
  }

  moveHistory.push(captureGameState());
  inputCooldownUntil = now + 110;
  advanceHazards();
  gameState = GameState.PLAYING;
}

function requestPlayerMove(rowDelta, colDelta) {
  if (gameState === GameState.GAME_OVER || gameState === GameState.LEVEL_CLEAR) {
    return;
  }

  const now = typeof performance === "undefined" ? Date.now() : performance.now();
  if (now < inputCooldownUntil) {
    return;
  }

  if (player.progress < 1) {
    queuedMove = { type: "move", rowDelta, colDelta };
    return;
  }

  if (Math.abs(rowDelta) + Math.abs(colDelta) !== 1) {
    triggerInvalidMove(rowDelta, colDelta);
    return;
  }

  const nextRow = player.row + rowDelta;
  const nextCol = player.col + colDelta;
  if (nextRow < 0 || nextRow >= ROWS || nextCol < 0 || nextCol >= COLS) {
    triggerInvalidMove(rowDelta, colDelta);
    return;
  }

  const targetTile = grid[nextRow][nextCol];
  if (targetTile.isGoal && (level === 4 || level === 5) && !keyCollected) {
    spawnParticleBurst(nextRow, nextCol, "hit");
    triggerInvalidMove(rowDelta, colDelta);
    return;
  }
  if (
    !evaluateRule(targetTile.value, RULE_CYCLE[activeRuleIndex]) ||
    isHazardCell(nextRow, nextCol)
  ) {
    spawnParticleBurst(nextRow, nextCol, "hit");
    triggerInvalidMove(rowDelta, colDelta);
    return;
  }

  startPlayerMove(nextRow, nextCol);
}

function triggerInvalidMove(rowDelta, colDelta) {
  if (gameState === GameState.GAME_OVER || gameState === GameState.LEVEL_CLEAR) {
    return;
  }

  inputCooldownUntil = (typeof performance === "undefined" ? Date.now() : performance.now()) + INPUT_COOLDOWN_MS;
  playDamageSound();
  moveHistory.push(captureGameState());
  lives = Math.max(0, lives - 1);
  invalidMoveCount += 1;
  invalidFlashTimer = INVALID_FLASH_DURATION;
  invalidShakeTimer = INVALID_SHAKE_DURATION;

  const directionLength = Math.hypot(rowDelta, colDelta);
  invalidShakeDirection = directionLength === 0
    ? { x: 0, y: 0 }
    : { x: colDelta / directionLength, y: rowDelta / directionLength };

  if (lives === 0) {
    queuedMove = null;
    gameState = GameState.GAME_OVER;
  } else {
    gameState = GameState.PLAYING;
  }
}

function handleKeyDown(event) {
  const key = event.key.toLowerCase();
  unlockAudio();
  if (gameState === GameState.LEVEL_CLEAR && (key === "enter" || key === " ")) {
    event.preventDefault();
    startNextLevel();
    return;
  }
  if (key === " " && level >= 2) {
    event.preventDefault();
    passTurn();
    return;
  }
  if (key === "escape" && tutorialTipVisible) {
    event.preventDefault();
    tutorialTipVisible = false;
    return;
  }
  if (key === "z" && !event.repeat) {
    event.preventDefault();
    undoMove();
    return;
  }
  if (key === "r" && !event.repeat) {
    event.preventDefault();
    restartGame();
    return;
  }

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
  const direction = directions[key];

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

function drawGoalPortal(centerX, centerY, size) {
  const pulse = 0.5 + 0.5 * Math.sin(portalAngle * 2);

  context.save();
  context.translate(centerX, centerY);

  const glow = context.createRadialGradient(0, 0, size * 0.03, 0, 0, size * 0.38);
  glow.addColorStop(0, `rgba(236, 212, 255, ${0.22 + pulse * 0.16})`);
  glow.addColorStop(1, "rgba(185, 135, 255, 0)");
  context.fillStyle = glow;
  context.beginPath();
  context.arc(0, 0, size * 0.38, 0, Math.PI * 2);
  context.fill();

  for (let ring = 0; ring < 3; ring += 1) {
    const direction = ring === 1 ? -0.75 : 1;
    const radius = size * (0.16 + ring * 0.075);
    context.save();
    context.rotate(portalAngle * direction + ring * 2.1);
    context.beginPath();
    context.arc(0, 0, radius, 0.25, Math.PI * 1.72);
    context.strokeStyle = ring === 1 ? "#cda4ff" : "#f0d8ff";
    context.lineWidth = Math.max(1, size * (0.065 - ring * 0.01));
    context.lineCap = "round";
    context.shadowColor = "#c893ff";
    context.shadowBlur = size * 0.12;
    context.stroke();

    context.beginPath();
    context.arc(radius, 0, size * 0.027, 0, Math.PI * 2);
    context.fillStyle = "#fff0ff";
    context.fill();
    context.restore();
  }

  context.restore();
}

function drawTile(tile, x, y, size) {
  const centerX = x + size / 2;
  const centerY = y + size / 2;
  const radius = Math.max(1, size * 0.18);

  if (tile.isStart) {
    context.fillStyle = "#167c70";
  } else if (tile.isGoal) {
    context.fillStyle = "#492b68";
  } else if (tile.visited) {
    context.fillStyle = "#245447";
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
      : tile.visited
        ? "#55c99b"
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
    drawGoalPortal(centerX, centerY, size);
  }

  context.fillStyle = tile.isStart || tile.isGoal ? "#ffffff" : "#c2cada";
  context.font = `600 ${Math.max(4, Math.min(18, size * 0.52))}px system-ui, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(String(tile.value), centerX, centerY);

  if (tile.isKey) {
    context.save();
    context.translate(centerX, centerY);
    context.rotate(portalAngle * 0.35);
    context.strokeStyle = "#ffe28a";
    context.fillStyle = "#ffd166";
    context.lineWidth = Math.max(1, size * 0.07);
    context.beginPath();
    context.arc(-size * 0.11, -size * 0.05, size * 0.1, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.moveTo(-size * 0.01, -size * 0.05);
    context.lineTo(size * 0.16, -size * 0.05);
    context.lineTo(size * 0.16, size * 0.07);
    context.moveTo(size * 0.08, size * 0.07);
    context.lineTo(size * 0.08, size * 0);
    context.stroke();
    context.restore();
  }

  if (tile.isGoal && (level === 4 || level === 5) && !keyCollected) {
    context.save();
    context.fillStyle = "#ff777f";
    context.font = `700 ${Math.max(7, size * 0.23)}px system-ui, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.shadowColor = "#ff777f";
    context.shadowBlur = size * 0.12;
    context.fillText("LOCK", centerX, centerY);
    context.restore();
  }
}

function drawBreadcrumbTrail(cellSize, gap, left, top) {
  if (visitedPath.length < 2) {
    return;
  }

  const stride = cellSize + gap;
  context.save();
  context.globalCompositeOperation = "lighter";
  context.strokeStyle = "rgba(95, 255, 197, 0.8)";
  context.lineWidth = Math.max(1.5, cellSize * 0.06);
  context.lineCap = "round";
  context.shadowColor = "#56ffc1";
  context.shadowBlur = Math.min(12, cellSize * 0.3);

  for (let index = 1; index < visitedPath.length; index += 1) {
    const previous = visitedPath[index - 1];
    const current = visitedPath[index];
    const rowDirection = current.row - previous.row;
    const colDirection = current.col - previous.col;
    const previousX = left + previous.col * stride + cellSize / 2;
    const previousY = top + previous.row * stride + cellSize / 2;
    const currentX = left + current.col * stride + cellSize / 2;
    const currentY = top + current.row * stride + cellSize / 2;

    context.beginPath();
    context.moveTo(
      previousX + colDirection * cellSize * 0.42,
      previousY + rowDirection * cellSize * 0.42,
    );
    context.lineTo(
      currentX - colDirection * cellSize * 0.42,
      currentY - rowDirection * cellSize * 0.42,
    );
    context.stroke();
  }

  context.restore();
}

function drawParticles(cellSize, gap, left, top) {
  if (particles.length === 0) {
    return;
  }

  const stride = cellSize + gap;
  context.save();
  context.globalCompositeOperation = "lighter";

  for (const particle of particles) {
    const alpha = particle.life / particle.lifetime;
    const x = left + (particle.x - 0.5) * stride + cellSize / 2;
    const y = top + (particle.y - 0.5) * stride + cellSize / 2;
    const tailX = x - particle.velocityX * cellSize * 0.035;
    const tailY = y - particle.velocityY * cellSize * 0.035;
    const radius = Math.max(1, particle.radius * cellSize);

    context.globalAlpha = alpha;
    context.strokeStyle = particle.color;
    context.fillStyle = particle.color;
    context.lineWidth = Math.max(1, radius * 0.7);
    context.shadowColor = particle.color;
    context.shadowBlur = radius * 3;
    context.beginPath();
    context.moveTo(tailX, tailY);
    context.lineTo(x, y);
    context.stroke();
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  context.restore();
}

function drawWarningCell(x, y, size, pulse) {
  const radius = Math.max(1, size * 0.18);
  const stripeSpacing = Math.max(4, size * 0.4);

  context.save();
  drawRoundedRect(x + 0.5, y + 0.5, size - 1, size - 1, radius);
  context.clip();
  context.globalAlpha = 0.12 + pulse * 0.12;
  context.fillStyle = "#ffbf47";
  context.fillRect(x, y, size, size);
  context.globalAlpha = 0.4 + pulse * 0.3;
  context.strokeStyle = "#ffd166";
  context.lineWidth = Math.max(1, size * 0.06);
  for (let offset = -size; offset < size; offset += stripeSpacing) {
    context.beginPath();
    context.moveTo(x + offset, y + size);
    context.lineTo(x + offset + size, y);
    context.stroke();
  }
  context.restore();

  drawRoundedRect(x + 0.5, y + 0.5, size - 1, size - 1, radius);
  context.strokeStyle = `rgba(255, 195, 77, ${0.35 + pulse * 0.55})`;
  context.lineWidth = Math.max(1, size * 0.07);
  context.stroke();
}

function drawHazards(cellSize, gap, left, top) {
  if (level < 2) {
    return;
  }

  const gridWidth = cellSize * COLS + gap * (COLS - 1);
  const gridHeight = cellSize * ROWS + gap * (ROWS - 1);
  const beamThickness = Math.max(2, cellSize * 0.1);
  const warningPulse = 0.5 + 0.5 * Math.sin(hazardPulseTime * 6);

  for (const hazardRowPosition of hazardRows) {
    const nextRow = (hazardRowPosition + 1) % ROWS;
    for (let col = 0; col < COLS; col += 1) {
      drawWarningCell(left + col * (cellSize + gap), top + nextRow * (cellSize + gap), cellSize, warningPulse);
    }
  }
  for (const hazardColPosition of hazardCols) {
    const nextCol = (hazardColPosition - 1 + COLS) % COLS;
    for (let row = 0; row < ROWS; row += 1) {
      drawWarningCell(left + nextCol * (cellSize + gap), top + row * (cellSize + gap), cellSize, warningPulse);
    }
  }

  context.save();
  context.fillStyle = "rgba(255, 55, 85, 0.22)";
  for (const hazardRowPosition of hazardRows) {
    const rowY = top + hazardRowPosition * (cellSize + gap);
    context.fillRect(left, rowY, gridWidth, cellSize);
  }
  for (const hazardColPosition of hazardCols) {
    const colX = left + hazardColPosition * (cellSize + gap);
    context.fillRect(colX, top, cellSize, gridHeight);
  }
  context.fillStyle = "rgba(255, 75, 100, 0.9)";
  for (const hazardRowPosition of hazardRows) {
    const rowY = top + hazardRowPosition * (cellSize + gap);
    context.fillRect(left, rowY + (cellSize - beamThickness) / 2, gridWidth, beamThickness);
  }
  for (const hazardColPosition of hazardCols) {
    const colX = left + hazardColPosition * (cellSize + gap);
    context.fillRect(colX + (cellSize - beamThickness) / 2, top, beamThickness, gridHeight);
  }
  context.restore();
}

function getGridLayout(width, height) {
  const gap = Math.min(4, Math.max(1, Math.floor(Math.min(width, height) * 0.006)));
  const padding = Math.min(24, Math.min(width, height) * 0.04);
  const contentTop = HUD_HEIGHT + (tutorialTipVisible ? TUTORIAL_TIP_HEIGHT + TUTORIAL_TIP_GAP : 0);
  const playAreaHeight = Math.max(0, height - contentTop);
  const cellSize = Math.max(
    0,
    Math.min(
      (width - padding * 2 - gap * (COLS - 1)) / COLS,
      (playAreaHeight - padding * 2 - gap * (ROWS - 1)) / ROWS,
    ),
  );
  const gridWidth = cellSize * COLS + gap * (COLS - 1);
  const gridHeight = cellSize * ROWS + gap * (ROWS - 1);
  const left = (width - gridWidth) / 2;
  const top = contentTop + (playAreaHeight - gridHeight) / 2;

  return { gap, cellSize, left, top };
}

function formatTime(secondsElapsed) {
  const totalSeconds = Math.floor(secondsElapsed);
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function formatElapsedTime() {
  return formatTime(elapsedSeconds);
}

function getHudLayout(width) {
  const inset = Math.min(14, width * 0.04);
  const panelX = inset;
  const panelY = 7;
  const panelWidth = width - inset * 2;
  const panelHeight = 98;
  const buttonHeight = 17;
  const buttonCount = 4;
  const buttonGap = 4;
  const availableActionWidth = Math.max(0, panelWidth - 20);
  const buttonWidth = Math.max(
    0,
    Math.min(44, (availableActionWidth - buttonGap * (buttonCount - 1)) / buttonCount),
  );
  const soundButtonWidth = buttonWidth;
  const buttonStride = buttonWidth + buttonGap;
  const actionStartX = panelX + panelWidth - 10 -
    (buttonWidth * buttonCount + buttonGap * (buttonCount - 1));
  const levelPillGap = 3;
  const levelPillWidth = 21;
  const levelPillY = panelY + 88;
  const levelPills = LEVEL_CONFIGS.map((config, index) => ({
    x: panelX + 10 + index * (levelPillWidth + levelPillGap),
    y: levelPillY,
    width: levelPillWidth,
    height: 14,
    level: config.number,
  }));

  return {
    panelX,
    panelY,
    panelWidth,
    panelHeight,
    badgeX: panelX + 8,
    badgeWidth: 40,
    contentX: panelX + 56,
    contentWidth: panelWidth - 72,
    undoButton: {
      x: actionStartX,
      y: panelY + 73,
      width: buttonWidth,
      height: buttonHeight,
    },
    passButton: {
      x: actionStartX + buttonStride,
      y: panelY + 73,
      width: buttonWidth,
      height: buttonHeight,
    },
    levelTwoButton: {
      x: actionStartX + buttonStride,
      y: panelY + 73,
      width: buttonWidth,
      height: buttonHeight,
    },
    restartButton: {
      x: actionStartX + buttonStride * 2,
      y: panelY + 73,
      width: buttonWidth,
      height: buttonHeight,
    },
    soundButton: {
      x: actionStartX + buttonStride * 3,
      y: panelY + 73,
      width: soundButtonWidth,
      height: buttonHeight,
    },
    levelPills,
  };
}

function drawHudButton(button, label, enabled) {
  drawRoundedRect(button.x, button.y, button.width, button.height, 5);
  context.fillStyle = enabled ? "#354052" : "#292f3b";
  context.fill();
  context.strokeStyle = enabled ? "#59677e" : "#394151";
  context.lineWidth = 1;
  context.stroke();
  context.fillStyle = enabled ? "#e7edf8" : "#778195";
  context.font = `700 ${Math.min(7, Math.max(4, button.width * 0.16))}px system-ui, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(label, button.x + button.width / 2, button.y + button.height / 2);
}

function drawRuleHud(width) {
  const {
    panelX,
    panelY,
    panelWidth,
    panelHeight,
    badgeX,
    badgeWidth,
    contentX,
    contentWidth,
    undoButton,
    passButton,
    levelTwoButton,
    restartButton,
    soundButton,
    levelPills,
  } = getHudLayout(width);
  const columnWidth = contentWidth / 3;
  const activeRule = RULE_CYCLE[activeRuleIndex];
  const nextRule = RULE_CYCLE[(activeRuleIndex + 1) % RULE_CYCLE.length];
  const movesRemaining = MOVES_PER_RULE_SHIFT - movesSinceRuleShift;

  drawRoundedRect(panelX, panelY, panelWidth, panelHeight, 8);
  context.fillStyle = "#202635";
  context.fill();
  context.strokeStyle = "#343d50";
  context.lineWidth = 1;
  context.stroke();

  drawRoundedRect(badgeX, panelY + 9, badgeWidth, 30, 6);
  context.fillStyle = "#2d3648";
  context.fill();
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#8994aa";
  context.font = "700 6px system-ui, sans-serif";
  context.fillText("LEVEL", badgeX + badgeWidth / 2, panelY + 17);
  context.fillStyle = "#ffd166";
  context.font = "700 11px system-ui, sans-serif";
  context.fillText(String(level).padStart(2, "0"), badgeX + badgeWidth / 2, panelY + 30);

  context.textAlign = "left";
  context.font = "700 7px system-ui, sans-serif";
  context.fillStyle = "#8994aa";
  context.fillText("ACTIVE RULE", contentX, panelY + 13);
  context.fillText("NEXT RULE", contentX + columnWidth, panelY + 13);
  context.fillText("SHIFT IN", contentX + columnWidth * 2, panelY + 13);

  context.font = "700 9px system-ui, sans-serif";
  context.fillStyle = "#e7edf8";
  context.fillText(RULE_LABELS[activeRule], contentX, panelY + 27, columnWidth - 5);
  context.fillStyle = "#aeb8ca";
  context.fillText(RULE_LABELS[nextRule], contentX + columnWidth, panelY + 27, columnWidth - 5);
  context.fillStyle = "#ffd166";
  context.fillText(`${movesRemaining} MOVES`, contentX + columnWidth * 2, panelY + 27, columnWidth - 5);

  const barX = panelX + 10;
  const barY = panelY + 42;
  const barWidth = panelWidth - 20;
  drawRoundedRect(barX, barY, barWidth, 3, 1.5);
  context.fillStyle = "#343d50";
  context.fill();
  drawRoundedRect(
    barX,
    barY,
    barWidth * (movesSinceRuleShift / MOVES_PER_RULE_SHIFT),
    3,
    1.5,
  );
  context.fillStyle = "#70d6b3";
  context.fill();

  context.textBaseline = "middle";
  context.font = "700 8px system-ui, sans-serif";
  context.fillStyle = "#c2cada";
  context.textAlign = "left";
  context.fillText(`SCORE ${score}`, panelX + 10, panelY + 63);
  context.textAlign = "center";
  context.fillStyle = lives === 1 ? "#ff777f" : "#c2cada";
  context.fillText("❤️ ".repeat(lives).trim(), panelX + panelWidth / 2, panelY + 63);
  context.textAlign = "right";
  context.fillStyle = "#c2cada";
  context.fillText(`TIME ${formatElapsedTime()}`, panelX + panelWidth - 10, panelY + 63);

  context.textAlign = "left";
  context.fillStyle = "#8994aa";
  context.font = "600 7px system-ui, sans-serif";
  const hintWidth = Math.max(0, undoButton.x - panelX - 18);
  if (hintWidth > 0) {
    context.fillText(
      level === 4 || level === 5
        ? (keyCollected ? "KEY COLLECTED" : "COLLECT KEY")
        : level >= 2
          ? "AMBER NEXT"
          : "Z TO UNDO",
      panelX + 10,
      panelY + 82,
      hintWidth,
    );
  }
  drawHudButton(undoButton, "UNDO", moveHistory.length > 0);
  if (level >= 2) {
    drawHudButton(passButton, "PASS", true);
  } else {
    drawHudButton(levelTwoButton, "STAGE 2", true);
  }
  drawHudButton(restartButton, "RESTART", true);
  drawHudButton(
    soundButton,
    audioUnavailable ? "NO AUDIO" : audioMuted ? "SOUND" : "MUTE",
    !audioUnavailable,
  );
  for (const pill of levelPills) {
    drawRoundedRect(pill.x, pill.y, pill.width, pill.height, 7);
    context.fillStyle = pill.level === level ? "#70d6b3" : "#354052";
    context.fill();
    context.strokeStyle = pill.level === level ? "#a5ead2" : "#59677e";
    context.lineWidth = 1;
    context.stroke();
    context.fillStyle = pill.level === level ? "#10251f" : "#c2cada";
    context.font = "700 7px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(`L${pill.level}`, pill.x + pill.width / 2, pill.y + pill.height / 2);
  }
}

function getTutorialTipLayout(width) {
  const inset = Math.min(14, width * 0.04);
  const panel = {
    x: inset,
    y: HUD_HEIGHT + TUTORIAL_TIP_GAP,
    width: width - inset * 2,
    height: TUTORIAL_TIP_HEIGHT,
  };

  return {
    panel,
    dismissButton: {
      x: panel.x + panel.width - 25,
      y: panel.y + 6,
      width: 18,
      height: 18,
    },
  };
}

function drawTutorialTip(width) {
  if (!tutorialTipVisible) {
    return;
  }

  const { panel, dismissButton } = getTutorialTipLayout(width);
  drawRoundedRect(panel.x, panel.y, panel.width, panel.height, 8);
  context.fillStyle = "#263244";
  context.fill();
  context.strokeStyle = "#53657e";
  context.lineWidth = 1;
  context.stroke();

  context.textAlign = "left";
  context.textBaseline = "middle";
  context.fillStyle = "#ffd166";
  context.font = "700 7px system-ui, sans-serif";
  context.fillText(`LEVEL ${level} TUTORIAL`, panel.x + 10, panel.y + 11);

  const activeRule = RULE_LABELS[RULE_CYCLE[activeRuleIndex]];
  const guidance = gameState === GameState.GAME_OVER
    ? "Out of lives. Undo a move or restart to retry."
    : gameState === GameState.TITLE
      ? `Start on green. Follow ${activeRule} tiles to the portal.`
      : `Active rule ${activeRule}: step onto matching tiles.`;
  context.fillStyle = "#e7edf8";
  context.font = "600 8px system-ui, sans-serif";
  context.fillText(guidance, panel.x + 10, panel.y + 27, panel.width - 40);
  context.fillStyle = "#aeb8ca";
  context.font = "7px system-ui, sans-serif";
  context.fillText("WASD/arrows or tap an adjacent tile.", panel.x + 10, panel.y + 42, panel.width - 40);

  drawRoundedRect(
    dismissButton.x,
    dismissButton.y,
    dismissButton.width,
    dismissButton.height,
    5,
  );
  context.fillStyle = "#354052";
  context.fill();
  context.fillStyle = "#e7edf8";
  context.font = "700 10px system-ui, sans-serif";
  context.textAlign = "center";
  context.fillText("X", dismissButton.x + dismissButton.width / 2, dismissButton.y + 9);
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

function drawGameOver(width, height) {
  context.fillStyle = "rgba(10, 12, 19, 0.78)";
  context.fillRect(0, 0, width, height);

  const panelWidth = Math.min(280, width - 32);
  const panelHeight = 168;
  const panelX = (width - panelWidth) / 2;
  const panelY = (height - panelHeight) / 2;
  const totalTime = campaignStats.totalTime + elapsedSeconds;
  const accuracyPercent = getCampaignAccuracy(
    campaignStats.validMoves + validMoveCount,
    campaignStats.invalidMoves + invalidMoveCount,
  );
  drawRoundedRect(panelX, panelY, panelWidth, panelHeight, 12);
  context.fillStyle = "#202635";
  context.fill();
  context.strokeStyle = "#ff777f";
  context.lineWidth = 2;
  context.stroke();

  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#ff777f";
  context.font = "700 20px system-ui, sans-serif";
  context.fillText("CAMPAIGN FAILED", width / 2, panelY + 30);
  context.fillStyle = "#e7edf8";
  context.font = "600 12px system-ui, sans-serif";
  context.fillText(`TOTAL SCORE  ${score}`, width / 2, panelY + 58);
  context.fillStyle = "#aeb8ca";
  context.font = "600 10px system-ui, sans-serif";
  context.fillText(`TOTAL TIME  ${formatTime(totalTime)}`, width / 2, panelY + 82);
  context.fillText(`OVERALL ACCURACY  ${accuracyPercent}%`, width / 2, panelY + 104);
  context.fillText(
    `ARENAS CLEARED  ${campaignStats.completedLevels}/${LEVEL_CONFIGS.length}`,
    width / 2,
    panelY + 126,
  );
  context.fillStyle = "#ff777f";
  context.font = "700 9px system-ui, sans-serif";
  context.fillText("PRESS R OR RESTART", width / 2, panelY + 150);
}

function getLevelClearLayout(width, height) {
  const panelWidth = Math.min(300, width - 32);
  const isFinalStage = level === LEVEL_CONFIGS[LEVEL_CONFIGS.length - 1].number;
  const panelHeight = isFinalStage ? 306 : 228;
  const panel = {
    x: (width - panelWidth) / 2,
    y: (height - panelHeight) / 2,
    width: panelWidth,
    height: panelHeight,
  };
  const buttonWidth = Math.min(220, panelWidth - 40);

  return {
    panel,
    startButton: {
      x: (width - buttonWidth) / 2,
      y: panel.y + panelHeight - 48,
      width: buttonWidth,
      height: 34,
    },
  };
}

function drawLevelClearModal(width, height) {
  if (completionStats === null) {
    return;
  }

  const { panel, startButton } = getLevelClearLayout(width, height);
  context.fillStyle = "rgba(8, 11, 18, 0.82)";
  context.fillRect(0, 0, width, height);

  drawRoundedRect(panel.x, panel.y, panel.width, panel.height, 16);
  context.fillStyle = "#202a39";
  context.fill();
  context.strokeStyle = "#70d6b3";
  context.lineWidth = 2;
  context.stroke();

  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#70d6b3";
  context.font = "700 18px system-ui, sans-serif";
  const isFinalStage = level === LEVEL_CONFIGS[LEVEL_CONFIGS.length - 1].number;
  const campaignComplete = campaignStats.completedLevels === LEVEL_CONFIGS.length;
  context.fillText(
    campaignComplete ? "5-LEVEL CAMPAIGN HALL" : isFinalStage ? "GRANDMASTER CLEAR" : `LEVEL ${level} CLEAR`,
    width / 2,
    panel.y + 29,
  );
  context.fillStyle = "#c2cada";
  context.font = "600 10px system-ui, sans-serif";
  context.fillText(`TIME  ${formatTime(completionStats.elapsedSeconds)}`, width / 2, panel.y + 57);
  context.fillText(`ACCURACY  ${completionStats.accuracyPercent}%`, width / 2, panel.y + 76);

  context.beginPath();
  context.moveTo(panel.x + 22, panel.y + 92);
  context.lineTo(panel.x + panel.width - 22, panel.y + 92);
  context.strokeStyle = "#39465a";
  context.lineWidth = 1;
  context.stroke();

  context.textAlign = "left";
  context.font = "10px system-ui, sans-serif";
  context.fillStyle = "#c2cada";
  context.fillText("TIME BONUS", panel.x + 24, panel.y + 111);
  context.textAlign = "right";
  context.fillText(`+${completionStats.timeBonus}`, panel.x + panel.width - 24, panel.y + 111);
  context.textAlign = "left";
  context.fillText("ACCURACY BONUS", panel.x + 24, panel.y + 130);
  context.textAlign = "right";
  context.fillText(`+${completionStats.accuracyBonus}`, panel.x + panel.width - 24, panel.y + 130);

  context.textAlign = "center";
  context.fillStyle = "#ffd166";
  context.font = "700 11px system-ui, sans-serif";
  context.fillText(`TOTAL BONUS  +${completionStats.totalBonus}`, width / 2, panel.y + 155);
  context.fillStyle = "#e7edf8";
  context.font = "600 10px system-ui, sans-serif";
  context.fillText(`SCORE  ${completionStats.finalScore}`, width / 2, panel.y + 173);

  if (isFinalStage) {
    context.fillStyle = "#ffd166";
    context.font = "700 13px system-ui, sans-serif";
    context.fillText(`RANK ${completionStats.campaignRank}`, width / 2, panel.y + 194);
    const pillWidth = 40;
    const pillGap = 4;
    const hallStartX = width / 2 - (pillWidth * LEVEL_CONFIGS.length + pillGap * (LEVEL_CONFIGS.length - 1)) / 2;
    for (const config of LEVEL_CONFIGS) {
      const pillIndex = config.number - 1;
      const pillX = hallStartX + pillIndex * (pillWidth + pillGap);
      const completed = campaignStats.completedStageNumbers.includes(config.number);
      drawRoundedRect(pillX, panel.y + 207, pillWidth, 16, 8);
      context.fillStyle = completed ? "#70d6b3" : "#343d50";
      context.fill();
      context.fillStyle = completed ? "#10251f" : "#8994aa";
      context.font = "700 8px system-ui, sans-serif";
      context.textAlign = "center";
      context.fillText(completed ? `L${config.number} ✓` : `L${config.number}`, pillX + pillWidth / 2, panel.y + 215);
    }
    context.fillStyle = "#c2cada";
    context.font = "600 9px system-ui, sans-serif";
    context.fillText(`TOTAL TIME  ${formatTime(completionStats.campaignTotalTime)}`, width / 2, panel.y + 234);
    context.fillText(`OVERALL ACCURACY  ${completionStats.campaignAccuracyPercent}%`, width / 2, panel.y + 249);
  }

  drawRoundedRect(startButton.x, startButton.y, startButton.width, startButton.height, 9);
  context.fillStyle = "#70d6b3";
  context.fill();
  context.fillStyle = "#10251f";
  context.font = "700 10px system-ui, sans-serif";
  context.fillText(
    level === LEVEL_CONFIGS.length ? "PLAY AGAIN" : `START LEVEL ${level + 1}`,
    width / 2,
    startButton.y + 17,
  );
}

function handlePointerDown(event) {
  if (event.button !== 0) {
    return;
  }

  unlockAudio();
  const bounds = canvas.getBoundingClientRect();
  const pointerX = event.clientX - bounds.left;
  const pointerY = event.clientY - bounds.top;
  if (event.pointerType === "touch") {
    touchGesture = {
      pointerId: event.pointerId,
      startX: pointerX,
      startY: pointerY,
    };
  }
  if (gameState === GameState.LEVEL_CLEAR) {
    const { startButton } = getLevelClearLayout(bounds.width, bounds.height);
    if (
      pointerX >= startButton.x && pointerX <= startButton.x + startButton.width &&
      pointerY >= startButton.y && pointerY <= startButton.y + startButton.height
    ) {
      touchGesture = null;
      startNextLevel();
    }
    touchGesture = null;
    return;
  }

  const hud = getHudLayout(bounds.width);
  for (const pill of hud.levelPills) {
    if (
      pointerX >= pill.x && pointerX <= pill.x + pill.width &&
      pointerY >= pill.y && pointerY <= pill.y + pill.height
    ) {
      touchGesture = null;
      const selectedConfig = LEVEL_CONFIGS.find((config) => config.number === pill.level);
      if (selectedConfig === undefined) {
        throw new RangeError(`Level ${pill.level} is not configured.`);
      }
      startLevel(selectedConfig, true);
      return;
    }
  }
  if (
    pointerX >= hud.soundButton.x && pointerX <= hud.soundButton.x + hud.soundButton.width &&
    pointerY >= hud.soundButton.y && pointerY <= hud.soundButton.y + hud.soundButton.height
  ) {
    touchGesture = null;
    toggleAudioMute();
    return;
  }
  if (
    pointerX >= hud.undoButton.x && pointerX <= hud.undoButton.x + hud.undoButton.width &&
    pointerY >= hud.undoButton.y && pointerY <= hud.undoButton.y + hud.undoButton.height
  ) {
    touchGesture = null;
    undoMove();
    return;
  }
  if (
    level >= 2 &&
    pointerX >= hud.passButton.x && pointerX <= hud.passButton.x + hud.passButton.width &&
    pointerY >= hud.passButton.y && pointerY <= hud.passButton.y + hud.passButton.height
  ) {
    touchGesture = null;
    passTurn();
    return;
  }
  if (
    level === 1 &&
    pointerX >= hud.levelTwoButton.x && pointerX <= hud.levelTwoButton.x + hud.levelTwoButton.width &&
    pointerY >= hud.levelTwoButton.y && pointerY <= hud.levelTwoButton.y + hud.levelTwoButton.height
  ) {
    touchGesture = null;
    const levelTwoConfig = LEVEL_CONFIGS.find((config) => config.number === 2);
    if (levelTwoConfig === undefined) {
      throw new RangeError("Level 2 is not configured.");
    }
    startLevel(levelTwoConfig, true);
    return;
  }
  if (
    pointerX >= hud.restartButton.x && pointerX <= hud.restartButton.x + hud.restartButton.width &&
    pointerY >= hud.restartButton.y && pointerY <= hud.restartButton.y + hud.restartButton.height
  ) {
    touchGesture = null;
    restartGame();
    return;
  }

  if (touchGesture !== null && event.pointerType === "touch") {
    if (tutorialTipVisible) {
      const { dismissButton } = getTutorialTipLayout(bounds.width);
      if (
        pointerX >= dismissButton.x && pointerX <= dismissButton.x + dismissButton.width &&
        pointerY >= dismissButton.y && pointerY <= dismissButton.y + dismissButton.height
      ) {
        touchGesture = null;
        tutorialTipVisible = false;
        return;
      }
    }
    return;
  }

  if (tutorialTipVisible) {
    const { dismissButton } = getTutorialTipLayout(bounds.width);
    if (
      pointerX >= dismissButton.x && pointerX <= dismissButton.x + dismissButton.width &&
      pointerY >= dismissButton.y && pointerY <= dismissButton.y + dismissButton.height
    ) {
      tutorialTipVisible = false;
      return;
    }
  }

  const { gap, cellSize, left, top } = getGridLayout(bounds.width, bounds.height);
  const localX = pointerX - left;
  const localY = pointerY - top;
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

function handlePointerUp(event) {
  if (touchGesture === null || event.pointerId !== touchGesture.pointerId) {
    return;
  }

  const gesture = touchGesture;
  touchGesture = null;
  unlockAudio();

  if (gameState === GameState.GAME_OVER || gameState === GameState.LEVEL_CLEAR) {
    return;
  }

  const bounds = canvas.getBoundingClientRect();
  const endX = event.clientX - bounds.left;
  const endY = event.clientY - bounds.top;
  const deltaX = endX - gesture.startX;
  const deltaY = endY - gesture.startY;

  if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) >= SWIPE_THRESHOLD_PX) {
    if (Math.abs(deltaX) > Math.abs(deltaY)) {
      requestPlayerMove(0, deltaX > 0 ? 1 : -1);
    } else {
      requestPlayerMove(deltaY > 0 ? 1 : -1, 0);
    }
    return;
  }

  const { gap, cellSize, left, top } = getGridLayout(bounds.width, bounds.height);
  const localX = endX - left;
  const localY = endY - top;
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

function handlePointerCancel(event) {
  if (touchGesture !== null && event.pointerId === touchGesture.pointerId) {
    touchGesture = null;
  }
}

function render() {
  const { width, height } = canvas.getBoundingClientRect();
  const { gap, cellSize, left, top } = getGridLayout(width, height);

  context.fillStyle = "#151923";
  context.clearRect(0, 0, width, height);
  context.fillRect(0, 0, width, height);

  const shakeProgress = invalidShakeTimer / INVALID_SHAKE_DURATION;
  const shakeMagnitude = 9 * shakeProgress * Math.sin((1 - shakeProgress) * Math.PI * 10);
  const shakeX = invalidShakeDirection.x * shakeMagnitude;
  const shakeY = invalidShakeDirection.y * shakeMagnitude;

  context.save();
  context.translate(shakeX, shakeY);

  for (const row of grid) {
    for (const tile of row) {
      const x = left + tile.col * (cellSize + gap);
      const y = top + tile.row * (cellSize + gap);
      drawTile(tile, x, y, cellSize);
    }
  }

  drawBreadcrumbTrail(cellSize, gap, left, top);
  drawHazards(cellSize, gap, left, top);
  drawPlayer(cellSize, gap, left, top);
  drawParticles(cellSize, gap, left, top);
  context.restore();

  drawRuleHud(width);
  drawTutorialTip(width);

  if (invalidFlashTimer > 0) {
    const flashOpacity = (invalidFlashTimer / INVALID_FLASH_DURATION) * 0.32;
    context.fillStyle = `rgba(255, 54, 68, ${flashOpacity})`;
    context.fillRect(0, 0, width, height);
  }

  if (gameState === GameState.GAME_OVER) {
    drawGameOver(width, height);
  } else if (gameState === GameState.LEVEL_CLEAR) {
    drawLevelClearModal(width, height);
  }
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
canvas.addEventListener("pointerup", handlePointerUp);
canvas.addEventListener("pointercancel", handlePointerCancel);
window.addEventListener("resize", resizeCanvas);
resizeCanvas();
window.requestAnimationFrame(gameLoop);

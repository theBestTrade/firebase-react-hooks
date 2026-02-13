const COLS = 10;
const ROWS = 20;
const BLOCK_SIZE = 30;

const COLORS = {
  I: '#53d7ff',
  O: '#f8e45c',
  T: '#be8eff',
  S: '#6fe7a4',
  Z: '#ff7998',
  J: '#6ea5ff',
  L: '#ffb266',
};

const SHAPES = {
  I: [[1, 1, 1, 1]],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
  ],
};

const scoreEl = document.getElementById('score');
const levelEl = document.getElementById('level');
const linesEl = document.getElementById('lines');
const overlayEl = document.getElementById('overlay');
const restartButton = document.getElementById('restart');

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
ctx.scale(BLOCK_SIZE, BLOCK_SIZE);

const nextCanvas = document.getElementById('next');
const nextCtx = nextCanvas.getContext('2d');
nextCtx.scale(30, 30);

const lineScores = [0, 100, 300, 500, 800];

let board = createBoard();
let currentPiece = null;
let nextPiece = null;
let score = 0;
let level = 1;
let lines = 0;
let gameOver = false;
let paused = false;
let dropCounter = 0;
let lastTime = 0;

function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

function randomPiece() {
  const types = Object.keys(SHAPES);
  const type = types[Math.floor(Math.random() * types.length)];
  const shape = SHAPES[type].map((row) => [...row]);
  return {
    type,
    matrix: shape,
    x: Math.floor((COLS - shape[0].length) / 2),
    y: 0,
  };
}

function drawCell(context, x, y, color) {
  context.fillStyle = color;
  context.fillRect(x, y, 1, 1);
  context.fillStyle = 'rgba(255, 255, 255, 0.12)';
  context.fillRect(x, y, 1, 0.08);
  context.fillStyle = 'rgba(0, 0, 0, 0.16)';
  context.fillRect(x, y + 0.92, 1, 0.08);
}

function drawBoard() {
  ctx.fillStyle = '#0a1120';
  ctx.fillRect(0, 0, COLS, ROWS);

  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      if (board[y][x]) {
        drawCell(ctx, x, y, board[y][x]);
      }
    }
  }

  drawPiece(currentPiece);
}

function drawPiece(piece) {
  if (!piece) return;
  piece.matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value) {
        drawCell(ctx, piece.x + x, piece.y + y, COLORS[piece.type]);
      }
    });
  });
}

function drawNext() {
  nextCtx.fillStyle = '#081228';
  nextCtx.fillRect(0, 0, 4, 4);
  if (!nextPiece) return;

  const offsetX = (4 - nextPiece.matrix[0].length) / 2;
  const offsetY = (4 - nextPiece.matrix.length) / 2;

  nextPiece.matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value) {
        drawCell(nextCtx, x + offsetX, y + offsetY, COLORS[nextPiece.type]);
      }
    });
  });
}

function collide(piece, nextX = piece.x, nextY = piece.y, matrix = piece.matrix) {
  for (let y = 0; y < matrix.length; y += 1) {
    for (let x = 0; x < matrix[y].length; x += 1) {
      if (matrix[y][x]) {
        const boardX = nextX + x;
        const boardY = nextY + y;

        if (boardX < 0 || boardX >= COLS || boardY >= ROWS) {
          return true;
        }

        if (boardY >= 0 && board[boardY][boardX]) {
          return true;
        }
      }
    }
  }
  return false;
}

function merge(piece) {
  piece.matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value && piece.y + y >= 0) {
        board[piece.y + y][piece.x + x] = COLORS[piece.type];
      }
    });
  });
}

function clearLines() {
  let cleared = 0;
  for (let y = ROWS - 1; y >= 0; y -= 1) {
    if (board[y].every((cell) => cell !== 0)) {
      board.splice(y, 1);
      board.unshift(Array(COLS).fill(0));
      cleared += 1;
      y += 1;
    }
  }

  if (cleared > 0) {
    lines += cleared;
    score += lineScores[cleared] * level;
    level = Math.floor(lines / 10) + 1;
    updateStats();
  }
}

function spawnPiece() {
  if (!nextPiece) {
    currentPiece = randomPiece();
    nextPiece = randomPiece();
  } else {
    currentPiece = nextPiece;
    nextPiece = randomPiece();
  }

  currentPiece.x = Math.floor((COLS - currentPiece.matrix[0].length) / 2);
  currentPiece.y = 0;

  if (collide(currentPiece)) {
    gameOver = true;
    setOverlay('게임 오버\n새 게임 버튼을 눌러 다시 시작하세요.');
  }

  drawNext();
}

function rotateMatrix(matrix, clockwise = true) {
  const rows = matrix.length;
  const cols = matrix[0].length;
  const rotated = Array.from({ length: cols }, () => Array(rows).fill(0));

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (clockwise) {
        rotated[x][rows - 1 - y] = matrix[y][x];
      } else {
        rotated[cols - 1 - x][y] = matrix[y][x];
      }
    }
  }

  return rotated;
}

function tryRotate(clockwise) {
  if (gameOver || paused) return;

  const rotated = rotateMatrix(currentPiece.matrix, clockwise);
  const kicks = [0, -1, 1, -2, 2];

  for (const kick of kicks) {
    if (!collide(currentPiece, currentPiece.x + kick, currentPiece.y, rotated)) {
      currentPiece.matrix = rotated;
      currentPiece.x += kick;
      return;
    }
  }
}

function moveHorizontal(dir) {
  if (gameOver || paused) return;

  const nextX = currentPiece.x + dir;
  if (!collide(currentPiece, nextX, currentPiece.y)) {
    currentPiece.x = nextX;
  }
}

function hardDrop() {
  if (gameOver || paused) return;

  while (!collide(currentPiece, currentPiece.x, currentPiece.y + 1)) {
    currentPiece.y += 1;
    score += 2;
  }

  lockPiece();
}

function softDrop() {
  if (gameOver || paused) return;

  if (!collide(currentPiece, currentPiece.x, currentPiece.y + 1)) {
    currentPiece.y += 1;
    score += 1;
  } else {
    lockPiece();
  }

  updateStats();
}

function lockPiece() {
  merge(currentPiece);
  clearLines();
  spawnPiece();
  updateStats();
}

function dropInterval() {
  return Math.max(100, 900 - (level - 1) * 70);
}

function update(time = 0) {
  const delta = time - lastTime;
  lastTime = time;

  if (!gameOver && !paused) {
    dropCounter += delta;
    if (dropCounter > dropInterval()) {
      dropCounter = 0;
      softDrop();
    }
  }

  drawBoard();
  requestAnimationFrame(update);
}

function setOverlay(message) {
  overlayEl.textContent = message;
  overlayEl.classList.remove('hidden');
}

function hideOverlay() {
  overlayEl.classList.add('hidden');
  overlayEl.textContent = '';
}

function updateStats() {
  scoreEl.textContent = score.toString();
  levelEl.textContent = level.toString();
  linesEl.textContent = lines.toString();
}

function togglePause() {
  if (gameOver) return;

  paused = !paused;
  if (paused) {
    setOverlay('일시정지\nP 또는 Esc로 계속');
  } else {
    hideOverlay();
  }
}

function resetGame() {
  board = createBoard();
  score = 0;
  level = 1;
  lines = 0;
  gameOver = false;
  paused = false;
  dropCounter = 0;
  lastTime = 0;
  currentPiece = null;
  nextPiece = null;
  hideOverlay();
  spawnPiece();
  updateStats();
  drawBoard();
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();

  if (['arrowleft', 'arrowright', 'arrowdown', 'arrowup', ' ', 'p', 'escape', 'x', 'z', 'q'].includes(key)) {
    event.preventDefault();
  }

  if (key === 'arrowleft') moveHorizontal(-1);
  else if (key === 'arrowright') moveHorizontal(1);
  else if (key === 'arrowdown') softDrop();
  else if (key === ' ' || key === 'spacebar') hardDrop();
  else if (key === 'arrowup' || key === 'x') tryRotate(true);
  else if (key === 'z' || key === 'q') tryRotate(false);
  else if (key === 'p' || key === 'escape') togglePause();
});

restartButton.addEventListener('click', resetGame);

resetGame();
update();

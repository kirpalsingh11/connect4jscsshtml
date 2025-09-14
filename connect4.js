// connect4.js
// Connect 4 with PvP / PvAI, 30 levels mapped to 100..3000 Elo,
// minimax with alpha-beta, flattened difficulty curve, mistake simulation,
// and drop animation replay on each placed piece.

const playerRed = 'R';
const playerYellow = 'Y';
let currplayer = playerRed;
let gameOver = false;
let board = [];
let currcolumns = [];
const rows = 6;
const cols = 7;
let gameMode = 'pvp';
let aiElo = 100;
let mistakeMade = false; // per-game flag

window.onload = () => {
  // Create level selector if present
  const aiLevelSelect = document.getElementById('aiLevel');
  if (aiLevelSelect) {
    aiLevelSelect.innerHTML = '';
    for (let i = 1; i <= 30; i++) {
      const option = document.createElement('option');
      option.value = i * 100; // 100..3000
      option.textContent = `Level ${i} (${i * 100} Elo)`;
      aiLevelSelect.appendChild(option);
    }
    aiLevelSelect.addEventListener('change', e => {
      aiElo = parseInt(e.target.value, 10);
      resetGame();
    });
  }

  const gm = document.getElementById('gameMode');
  if (gm) {
    gm.addEventListener('change', e => {
      gameMode = e.target.value;
      const sel = document.getElementById('aiLevel');
      if (sel) sel.style.display = gameMode === 'ai' ? 'inline' : 'none';
      resetGame();
    });
  }

  const resetBtn = document.getElementById('reset');
  if (resetBtn) resetBtn.addEventListener('click', resetGame);

  setGame();
};

/* ---------- Setup & UI helpers ---------- */
function setGame() {
  board = [];
  currcolumns = Array(cols).fill(rows - 1);
  const boardElem = document.getElementById('board');
  if (!boardElem) throw new Error("Missing #board element");
  boardElem.innerHTML = '';

  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) {
      row.push('');
      const tile = document.createElement('div');
      tile.id = `${r}-${c}`;
      tile.className = 'tile';
      tile.addEventListener('click', setPiece);
      boardElem.appendChild(tile);
    }
    board.push(row);
  }

  currplayer = playerRed;
  gameOver = false;
  mistakeMade = false;
  const winnerElem = document.getElementById('winner');
  if (winnerElem) winnerElem.innerText = '';
}

/* Place piece in column when user clicks */
function setPiece() {
  if (gameOver) return;
  const id = this.id;
  const [, cStr] = id.split('-');
  const c = parseInt(cStr, 10);
  const r = currcolumns[c];
  if (r < 0) return; // full

  // place
  board[r][c] = currplayer;
  placeTileUI(r, c, currplayer);
  currcolumns[c]--;

  if (checkWinner()) return;

  // swap
  currplayer = currplayer === playerRed ? playerYellow : playerRed;

  // AI turn
  if (!gameOver && gameMode === 'ai' && currplayer === playerYellow) {
    setTimeout(() => aiMove(), 250);
  }
}

/* UI placement + replay drop animation */
function placeTileUI(r, c, player) {
  const tile = document.getElementById(`${r}-${c}`);
  if (!tile) return;
  tile.classList.add(player === playerRed ? 'red-piece' : 'yellow-piece');

  // replay animation by toggling
  tile.style.animation = 'none';
  // eslint-disable-next-line no-unused-expressions
  tile.offsetHeight;
  tile.style.animation = null;
}

/* ---------- AI / Minimax helpers ---------- */

/* Return valid columns given a columns array */
function getValidCols(columns) {
  return columns.map((v, i) => (v >= 0 ? i : null)).filter(i => i !== null);
}

/* Copy board and columns (deep-ish copy) */
function copyBoard(srcBoard) {
  return srcBoard.map(row => row.slice());
}
function copyColumns(colsArr) {
  return colsArr.slice();
}

/* Simulate placing a piece in col; returns row index or -1 if full */
function simulateMove(boardState, columnsState, col, player) {
  const row = columnsState[col];
  if (row < 0) return -1;
  boardState[row][col] = player;
  columnsState[col] = row - 1;
  return row;
}

/* Unapply a simulated move: set cell to '' and restore column */
function undoSimulatedMove(boardState, columnsState, col, priorRow) {
  boardState[priorRow][col] = '';
  columnsState[col] = priorRow;
}

/* Basic terminal check for a given player on a board */
function isWinningBoard(boardState, player) {
  // Horizontal
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols - 3; c++) {
      if (boardState[r][c] === player &&
          boardState[r][c + 1] === player &&
          boardState[r][c + 2] === player &&
          boardState[r][c + 3] === player) return true;
    }
  }
  // Vertical
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows - 3; r++) {
      if (boardState[r][c] === player &&
          boardState[r + 1][c] === player &&
          boardState[r + 2][c] === player &&
          boardState[r + 3][c] === player) return true;
    }
  }
  // Diagonal down-right
  for (let r = 0; r < rows - 3; r++) {
    for (let c = 0; c < cols - 3; c++) {
      if (boardState[r][c] === player &&
          boardState[r + 1][c + 1] === player &&
          boardState[r + 2][c + 2] === player &&
          boardState[r + 3][c + 3] === player) return true;
    }
  }
  // Diagonal up-right
  for (let r = 3; r < rows; r++) {
    for (let c = 0; c < cols - 3; c++) {
      if (boardState[r][c] === player &&
          boardState[r - 1][c + 1] === player &&
          boardState[r - 2][c + 2] === player &&
          boardState[r - 3][c + 3] === player) return true;
    }
  }
  return false;
}

/* Evaluate board heuristic: higher = good for AI (Y) */
function evaluateBoardHeuristic(boardState) {
  let score = 0;
  const center = Math.floor(cols / 2);

  // center preference
  for (let r = 0; r < rows; r++) {
    if (boardState[r][center] === playerYellow) score += 3;
    else if (boardState[r][center] === playerRed) score -= 3;
  }

  // window scoring helper
  function windowScore(windowArr, player) {
    const count = (p) => windowArr.filter(x => x === p).length;
    const emptyCount = windowArr.filter(x => x === '').length;
    const playerCount = count(player);
    if (playerCount === 4) return 1000;
    if (playerCount === 3 && emptyCount === 1) return 5;
    if (playerCount === 2 && emptyCount === 2) return 2;
    return 0;
  }

  // horizontal
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols - 3; c++) {
      const w = [boardState[r][c], boardState[r][c + 1], boardState[r][c + 2], boardState[r][c + 3]];
      score += windowScore(w, playerYellow);
      score -= windowScore(w, playerRed);
    }
  }
  // vertical
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows - 3; r++) {
      const w = [boardState[r][c], boardState[r + 1][c], boardState[r + 2][c], boardState[r + 3][c]];
      score += windowScore(w, playerYellow);
      score -= windowScore(w, playerRed);
    }
  }
  // diag down-right
  for (let r = 0; r < rows - 3; r++) {
    for (let c = 0; c < cols - 3; c++) {
      const w = [boardState[r][c], boardState[r + 1][c + 1], boardState[r + 2][c + 2], boardState[r + 3][c + 3]];
      score += windowScore(w, playerYellow);
      score -= windowScore(w, playerRed);
    }
  }
  // diag up-right
  for (let r = 3; r < rows; r++) {
    for (let c = 0; c < cols - 3; c++) {
      const w = [boardState[r][c], boardState[r - 1][c + 1], boardState[r - 2][c + 2], boardState[r - 3][c + 3]];
      score += windowScore(w, playerYellow);
      score -= windowScore(w, playerRed);
    }
  }

  return score;
}

/* Minimax with alpha-beta. Uses local columns array to avoid mutating global game state. */
function minimaxSim(boardState, columnsState, depth, isMaximizing, alpha, beta) {
  const valid = getValidCols(columnsState);

  if (isWinningBoard(boardState, playerYellow)) return 1000000;
  if (isWinningBoard(boardState, playerRed)) return -1000000;
  if (valid.length === 0 || depth === 0) {
    return evaluateBoardHeuristic(boardState);
  }

  if (isMaximizing) {
    let maxEval = -Infinity;
    for (const col of valid) {
      const row = simulateMove(boardState, columnsState, col, playerYellow);
      if (row === -1) continue;
      const evalScore = minimaxSim(boardState, columnsState, depth - 1, false, alpha, beta);
      undoSimulatedMove(boardState, columnsState, col, row);
      maxEval = Math.max(maxEval, evalScore);
      alpha = Math.max(alpha, evalScore);
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const col of valid) {
      const row = simulateMove(boardState, columnsState, col, playerRed);
      if (row === -1) continue;
      const evalScore = minimaxSim(boardState, columnsState, depth - 1, true, alpha, beta);
      undoSimulatedMove(boardState, columnsState, col, row);
      minEval = Math.min(minEval, evalScore);
      beta = Math.min(beta, evalScore);
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

/* Map Elo (100..3000) to difficulty settings (depth, mistakeChance, randomMoveChance)
   Flattened progression so mid-levels aren't too strong. */
function difficultyFromElo(elo) {
  const level = Math.min(30, Math.max(1, Math.round(elo / 100)));
  let depth; // minimax depth
  let mistakeChance; // chance to deliberately pick a suboptimal move once per game
  let randomMoveChance; // chance to just pick a random valid move this turn (simulating weak thinking)

  if (level <= 3) {
    depth = 1; mistakeChance = 0.7; randomMoveChance = 0.6;
  } else if (level <= 6) {
    depth = 1; mistakeChance = 0.6; randomMoveChance = 0.5;
  } else if (level <= 10) {
    depth = 2; mistakeChance = 0.45; randomMoveChance = 0.35;
  } else if (level <= 15) {
    depth = 2; mistakeChance = 0.3; randomMoveChance = 0.15;
  } else if (level <= 20) {
    depth = 3; mistakeChance = 0.18; randomMoveChance = 0.08;
  } else if (level <= 24) {
    depth = 4; mistakeChance = 0.08; randomMoveChance = 0.04;
  } else if (level <= 29) {
    depth = 5; mistakeChance = 0.03; randomMoveChance = 0.01;
  } else {
    depth = 6; mistakeChance = 0.001; randomMoveChance = 0.001; // near-perfect
  }

  return { level, depth, mistakeChance, randomMoveChance };
}

/* Get best move according to difficulty settings */
function getBestMove(elo) {
  const settings = difficultyFromElo(elo);
  const available = getValidCols(currcolumns);
  if (available.length === 0) return null;

  // Very low-level behavior: sometimes pick fully random (simulate weak thinking)
  if (Math.random() < settings.randomMoveChance) {
    return available[Math.floor(Math.random() * available.length)];
  }

  // Evaluate moves with minimax using copies
  const moves = [];
  for (const col of available) {
    const boardCopy = copyBoard(board);
    const colsCopy = copyColumns(currcolumns);
    const row = simulateMove(boardCopy, colsCopy, col, playerYellow);
    if (row === -1) continue;
    const score = minimaxSim(boardCopy, colsCopy, settings.depth - 1, false, -Infinity, Infinity);
    // no need to undo because we used a copy
    moves.push({ col, score });
  }
  if (moves.length === 0) return available[0];

  // sort best first
  moves.sort((a, b) => b.score - a.score);

  // Mistake injection (once per game) — pick suboptimal among top few
  if (!mistakeMade && Math.random() < settings.mistakeChance) {
    mistakeMade = true;
    // prefer 2nd..4th best if available, else random
    const pool = moves.slice(1, Math.min(4, moves.length));
    if (pool.length > 0) {
      return pool[Math.floor(Math.random() * pool.length)].col;
    }
    return moves[Math.floor(Math.random() * moves.length)].col;
  }

  // otherwise best
  return moves[0].col;
}

/* ---------- AI move wrapper ---------- */
function aiMove() {
  if (gameOver) return;
  const col = getBestMove(aiElo);
  if (col === null || col === undefined) {
    // fallback: pick any valid column
    const avail = getValidCols(currcolumns);
    if (avail.length === 0) return;
    placeAIMove(avail[Math.floor(Math.random() * avail.length)]);
    return;
  }
  placeAIMove(col);
}
function placeAIMove(col) {
  const row = currcolumns[col];
  if (row < 0) return;
  board[row][col] = playerYellow;
  placeTileUI(row, col, playerYellow);
  currcolumns[col]--;
  if (checkWinner()) return;
  currplayer = playerRed;
}

/* ---------- Winner detection (real game state) ---------- */
function checkWinner() {
  // Horizontal
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols - 3; c++) {
      const v = board[r][c];
      if (v && v === board[r][c + 1] && v === board[r][c + 2] && v === board[r][c + 3]) {
        return setWinner(r, c);
      }
    }
  }
  // Vertical
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows - 3; r++) {
      const v = board[r][c];
      if (v && v === board[r + 1][c] && v === board[r + 2][c] && v === board[r + 3][c]) {
        return setWinner(r, c);
      }
    }
  }
  // Diagonal down-right
  for (let r = 0; r < rows - 3; r++) {
    for (let c = 0; c < cols - 3; c++) {
      const v = board[r][c];
      if (v && v === board[r + 1][c + 1] && v === board[r + 2][c + 2] && v === board[r + 3][c + 3]) {
        return setWinner(r, c);
      }
    }
  }
  // Diagonal up-right
  for (let r = 3; r < rows; r++) {
    for (let c = 0; c < cols - 3; c++) {
      const v = board[r][c];
      if (v && v === board[r - 1][c + 1] && v === board[r - 2][c + 2] && v === board[r - 3][c + 3]) {
        return setWinner(r, c);
      }
    }
  }

  // draw
  if (currcolumns.every(x => x < 0)) {
    const w = document.getElementById('winner');
    if (w) w.innerText = 'Draw!';
    gameOver = true;
    return true;
  }

  return false;
}
function setWinner(r, c) {
  const text = board[r][c] === playerRed ? 'Red Wins!' : 'Yellow Wins!';
  const w = document.getElementById('winner');
  if (w) w.innerText = text;
  gameOver = true;
  return true;
}

/* ---------- Reset ---------- */
function resetGame() {
  setGame();
}

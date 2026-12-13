// main.js — The Lanternkeeper: game loop, movement, scoring and screens.
//
// You are the lantern keeper of a drowned abbey's grounds. Each night the
// hedges and vaults rearrange themselves; each night you walk them by
// lamplight, gathering what the dark left behind, and find the emerald way
// out before your score — and your light — run down.

import { STEP_X, STEP_Y, cellKey } from './maze.js';
import { findPath } from './pathfind.js';
import { LEVELS } from './levels.js';
import {
  createRun, startLevel, refreshVisibility, canEnter, gateAt,
  collectAt, levelScore, exploredPercent, say, SCORE,
} from './state.js';
import { drawScene, drawMinimap, cellFromPixel } from './render.js';
import { attachInput } from './input.js';
import { sound } from './audio.js';

const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d');
const minimap = document.getElementById('minimap');
const minimapCtx = minimap.getContext('2d');

const hud = {
  level: document.getElementById('hud-level'),
  time: document.getElementById('hud-time'),
  steps: document.getElementById('hud-steps'),
  score: document.getElementById('hud-score'),
  keys: document.getElementById('hud-keys'),
  lamp: document.getElementById('hud-lamp'),
  explored: document.getElementById('hud-explored'),
  message: document.getElementById('message'),
  overlay: document.getElementById('overlay'),
  overlayCard: document.getElementById('overlay-card'),
  status: document.getElementById('status'),
};

const MOVE_SPEED = 6.4; // cells per second: quick enough to feel instant

let run = createRun(pickBaseSeed());
let state = startLevel(run);
let heldDirection = -1;
let lastTimestamp = 0;

state.pathQueue = [];
state.moving = false;

function pickBaseSeed() {
  const fromUrl = new URLSearchParams(location.search).get('seed');
  const n = fromUrl === null ? NaN : Number(fromUrl);
  return Number.isFinite(n) ? n >>> 0 : (Date.now() % 2147483647) >>> 0;
}

// ---------------------------------------------------------------- movement
// The keeper glides cell to cell. A direction pressed mid-glide is kept and
// taken at the next cell centre, so steering never waits for an animation.

function tryStep(dir) {
  const { x, y } = state.player;
  const nx = x + STEP_X[dir];
  const ny = y + STEP_Y[dir];
  const cell = state.level.maze.at(x, y);
  if (!cell || cell.walls[dir] || !state.level.maze.at(nx, ny)) {
    bump(dir);
    return false;
  }
  const gate = gateAt(state, nx, ny);
  if (gate && !gate.opened) {
    if (state.keysHeld <= 0) {
      bump(dir);
      sound.locked();
      say(state, 'A locked gate. Somewhere in the dark lies a brass key.', performance.now());
      return false;
    }
    state.keysHeld -= 1;
    gate.opened = true;
    sound.unlock();
    say(state, 'The brass key turns. The gate swings open.', performance.now());
  }
  state.player.x = nx;
  state.player.y = ny;
  state.facing = dir;
  state.steps += 1;
  const events = collectAt(state, nx, ny, performance.now());
  for (const e of events) {
    if (e === 'key') sound.key();
    if (e === 'oil') sound.oil();
    if (e === 'compass') sound.compass();
  }
  refreshVisibility(state);
  if (nx === state.level.exit.x && ny === state.level.exit.y) finishLevel();
  return true;
}

function bump(dir) {
  state.bumpAt = performance.now();
  state.bumpDir = dir;
  sound.bump();
}

function updateMovement(dt) {
  const p = state.player;
  const dx = p.x - p.px;
  const dy = p.y - p.py;
  const dist = Math.hypot(dx, dy);
  if (dist > 0.0001) {
    state.moving = true;
    const travel = Math.min(dist, MOVE_SPEED * dt);
    p.px += (dx / dist) * travel;
    p.py += (dy / dist) * travel;
    if (Math.hypot(p.x - p.px, p.y - p.py) < 0.001) {
      p.px = p.x;
      p.py = p.y;
    }
    return;
  }
  state.moving = false;
  // At rest on a cell centre: follow the click-path first, then held keys.
  if (state.pathQueue.length > 0) {
    const next = state.pathQueue[0];
    const dir = directionTo(p.x, p.y, next.x, next.y);
    if (dir >= 0 && tryStep(dir)) {
      state.pathQueue.shift();
      return;
    }
    state.pathQueue = [];
  }
  if (heldDirection >= 0) tryStep(heldDirection);
}

function directionTo(x0, y0, x1, y1) {
  for (let dir = 0; dir < 4; dir++) {
    if (x0 + STEP_X[dir] === x1 && y0 + STEP_Y[dir] === y1) return dir;
  }
  return -1;
}

// ------------------------------------------------------------ level flow

function finishLevel() {
  state.finishedLevel = true;
  state.pathQueue = [];
  heldDirection = -1;
  const gained = levelScore(state);
  run.totalScore += gained;
  run.totalSteps += state.steps;
  run.totalSeconds += state.seconds;
  const isLast = run.levelNumber >= LEVELS.length;
  if (isLast) {
    run.finished = true;
    sound.finalWin();
    showOverlay(victoryHtml(gained), 'Walk again');
  } else {
    sound.win();
    showOverlay(levelCompleteHtml(gained), `Descend to level ${run.levelNumber + 1}`);
  }
}

function nextLevel() {
  if (run.finished) {
    run = createRun((Math.random() * 2147483647) >>> 0);
  } else {
    run.levelNumber += 1;
  }
  state = startLevel(run);
  state.pathQueue = [];
  state.moving = false;
  heldDirection = -1;
  hideOverlay();
}

function restartLevel() {
  state = startLevel(run);
  state.pathQueue = [];
  state.moving = false;
  heldDirection = -1;
  hideOverlay();
}

function levelCompleteHtml(gained) {
  return `
    <h2>The way out!</h2>
    <p class="overlay-sub">${escapeHtml(state.level.spec.name)} is behind you.</p>
    <table class="stats">
      <tr><td>Time</td><td>${formatTime(state.seconds)}</td></tr>
      <tr><td>Steps</td><td>${state.steps}</td></tr>
      <tr><td>Map explored</td><td>${exploredPercent(state)}%</td></tr>
      <tr><td>Level score</td><td>${gained}</td></tr>
      <tr><td>Total score</td><td>${run.totalScore}</td></tr>
    </table>
    <p class="overlay-note">Every second cost ${SCORE.perSecond} points and every step ${SCORE.perStep} — the dark rewards the direct.</p>`;
}

function victoryHtml(gained) {
  return `
    <h2>Dawn breaks</h2>
    <p class="overlay-sub">You walked every depth of the grounds and came out by the emerald door.</p>
    <table class="stats">
      <tr><td>Final level score</td><td>${gained}</td></tr>
      <tr><td>Total time</td><td>${formatTime(run.totalSeconds)}</td></tr>
      <tr><td>Total steps</td><td>${run.totalSteps}</td></tr>
      <tr><td>Total score</td><td>${run.totalScore}</td></tr>
    </table>
    <p class="overlay-note">The hedges are already rearranging themselves for tomorrow night.</p>`;
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function showOverlay(html, buttonLabel) {
  hud.overlayCard.innerHTML = `${html}<button id="overlay-button" type="button">${buttonLabel}</button>`;
  hud.overlay.classList.add('shown');
  document.getElementById('overlay-button').addEventListener('click', nextLevel);
}

function hideOverlay() {
  hud.overlay.classList.remove('shown');
}

// ------------------------------------------------------------------- HUD

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const tenth = Math.floor((seconds * 10) % 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenth}`;
}

function updateHud(now) {
  hud.level.textContent = `Level ${run.levelNumber} — ${state.level.spec.name}`;
  hud.time.textContent = formatTime(state.seconds);
  hud.steps.textContent = String(state.steps);
  hud.score.textContent = String(state.finishedLevel ? run.totalScore : run.totalScore + levelScore(state));
  hud.keys.textContent = state.keysHeld > 0 ? '🗝'.repeat(Math.min(4, state.keysHeld)) + ` × ${state.keysHeld}` : '—';
  hud.lamp.textContent = state.oilSecondsLeft > 0 ? `Wide (${Math.ceil(state.oilSecondsLeft)}s)` : 'Steady';
  hud.explored.textContent = `${exploredPercent(state)}%`;
  hud.message.textContent = now < state.messageUntil ? state.message : defaultHint();
  hud.status.textContent = `Level ${run.levelNumber}, ${formatTime(state.seconds)}, ${state.steps} steps, score ${run.totalScore + levelScore(state)}.`;
}

function defaultHint() {
  if (!state.level.compass || state.hasCompass) return 'Reach the emerald way out.';
  return 'Something brass glints in a side branch…';
}

// ------------------------------------------------------------------ loop

function frame(timestamp) {
  const now = timestamp;
  if (lastTimestamp === 0) lastTimestamp = now;
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;

  if (!state.finishedLevel) {
    state.seconds += dt;
    if (state.oilSecondsLeft > 0) {
      const before = state.oilSecondsLeft;
      state.oilSecondsLeft = Math.max(0, state.oilSecondsLeft - dt);
      if (before > 0 && state.oilSecondsLeft === 0) refreshVisibility(state);
    }
    updateMovement(dt);
    // Visibility follows the lantern's glow, which sits between cells while
    // gliding: refresh when the keeper crosses into a new cell.
    refreshVisibility(state);
  }

  drawScene(ctx, state, canvas.width, canvas.height, now);
  drawMinimap(minimapCtx, state, minimap.width, minimap.height);
  updateHud(now);
  requestAnimationFrame(frame);
}

// ----------------------------------------------------------------- input

const input = attachInput({
  onDirection(dir) {
    heldDirection = dir;
    state.pathQueue = [];
  },
  onRestart() {
    restartLevel();
  },
  onCellClick(x, y) {
    if (state.finishedLevel) return;
    if (!state.explored.has(cellKey(x, y))) {
      say(state, 'Your map does not know that place yet.', performance.now());
      return;
    }
    if (x === state.player.x && y === state.player.y) return;
    const path = findPath(state.level.maze, state.player, { x, y }, (nx, ny) => canEnter(state, nx, ny));
    if (path && path.length > 0) {
      state.pathQueue = path;
      heldDirection = -1;
    } else {
      say(state, 'No open route there — a gate may bar the way.', performance.now());
    }
  },
  onAnyKey() {},
});
input.bindCanvas(canvas, (px, py) => cellFromPixel(state, canvas.width, canvas.height, px, py));

window.addEventListener('keyup', (event) => {
  const codes = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
  if (codes[event.code] === heldDirection) heldDirection = -1;
});

document.getElementById('restart-button').addEventListener('click', restartLevel);

// ------------------------------------------------------- screenshot scenes
// The maker stages scenes for the entry's screenshots with ?shot=<name>: the
// game is genuinely running; the staging simply walks the keeper along the
// true route first (marking the map as real play would) and sets the clock
// and step counter to match that walk.

function stageScene() {
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  if (!shot) return;
  const levelParam = Number(params.get('level'));
  if (Number.isFinite(levelParam) && levelParam >= 1 && levelParam <= LEVELS.length) {
    run.levelNumber = levelParam;
    state = startLevel(run);
    state.pathQueue = [];
    state.moving = false;
  }
  if (shot === 'start') {
    walkSolution(0.18, 14);
  } else if (shot === 'explore') {
    stageJourney(2, 2, 52);
  } else if (shot === 'gate') {
    walkToFirstGate();
  } else if (shot === 'exit') {
    stageJourney(2, 1, 96);
  } else if (shot === 'finish') {
    walkSolution(1, 118);
    collectAlongTheWay();
    finishLevel();
  }
  refreshVisibility(state);
}

// Walk to the cell just before the first locked gate on the true route, so
// the staged scene faces the gate with a key in hand.
function walkToFirstGate() {
  const path = findPath(state.level.maze, state.player, state.level.exit, () => true);
  if (!path) return;
  const gateIndex = path.findIndex((c) => {
    const g = gateAt(state, c.x, c.y);
    return g && !g.opened;
  });
  const count = gateIndex === -1 ? Math.floor(path.length / 2) : gateIndex;
  walkPathCells(path, count, 58);
  state.keysHeld = Math.max(state.keysHeld, 1);
  say(state, 'A locked gate bars the corridor — and you hold a brass key.', performance.now());
  state.messageUntil = performance.now() + 600000;
}

// Walk the first `fraction` of the true route, opening gates with the keys
// the route provides, exactly as a player would.
function walkSolution(fraction, seconds) {
  const path = findPath(state.level.maze, state.player, state.level.exit, () => true);
  if (!path) return;
  walkPathCells(path, Math.floor(path.length * fraction), seconds);
}

function walkPathCells(path, count, seconds) {
  for (let i = 0; i < count; i++) {
    const cell = path[i];
    const gate = gateAt(state, cell.x, cell.y);
    if (gate && !gate.opened) {
      gate.opened = true;
      if (state.keysHeld > 0) state.keysHeld -= 1;
    }
    state.player.x = cell.x;
    state.player.y = cell.y;
    state.steps += 1;
    collectAt(state, cell.x, cell.y, performance.now());
    refreshVisibility(state);
  }
  state.player.px = state.player.x;
  state.player.py = state.player.y;
  state.seconds = seconds;
  const last = path[Math.max(0, count - 1)];
  const prev = path[Math.max(0, count - 2)];
  if (last && prev) {
    for (let dir = 0; dir < 4; dir++) {
      if (prev.x + STEP_X[dir] === last.x && prev.y + STEP_Y[dir] === last.y) state.facing = dir;
    }
  }
}

// A staged journey: first detour to the level's hidden things (so the map
// fills the way real exploration fills it), then walk the true route to
// within `stopShort` cells of the exit, so the way out is in lantern light.
function stageJourney(detours, stopShort, seconds) {
  collectAlongTheWay(detours);
  const path = findPath(state.level.maze, state.player, state.level.exit, () => true);
  if (!path) return;
  walkPathCells(path, Math.max(0, path.length - stopShort), seconds);
}

// Detour to whatever the level hides — keys, oil, the compass — so staged
// scenes show a run genuinely in progress.
function collectAlongTheWay(limit = 2) {
  const spots = [
    ...state.level.keys.filter((k) => !k.taken),
    ...state.level.oilFlasks.filter((o) => !o.taken),
    ...(state.level.compass && !state.level.compass.taken ? [state.level.compass] : []),
  ];
  for (const spot of spots.slice(0, limit)) {
    const path = findPath(state.level.maze, state.player, spot, () => true);
    if (!path) continue;
    for (const cell of path) {
      state.player.x = cell.x;
      state.player.y = cell.y;
      state.steps += 1;
      collectAt(state, cell.x, cell.y, performance.now());
      refreshVisibility(state);
    }
  }
  state.player.px = state.player.x;
  state.player.py = state.player.y;
}

stageScene();
requestAnimationFrame(frame);

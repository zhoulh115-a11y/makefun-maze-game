// state.js — the living run: where the keeper stands, what the lantern has
// revealed, what has been picked up, and what the run is worth.
//
// Fog of war lives here. A cell is "explored" once the lantern light has
// touched it, and stays on the map forever after; a cell is "visible" only
// while light reaches it now. The minimap fills in from the explored set.

import { STEP_X, STEP_Y, cellKey } from './maze.js';
import { buildLevel } from './levels.js';

// Score economy: a level starts full and leaks away with time and steps, so
// every wrong turn costs points. Pickups and a clean exit pay back.
export const SCORE = {
  levelBase: 1000,
  perSecond: 4,
  perStep: 2,
  keyBonus: 100,
  oilBonus: 50,
  compassBonus: 150,
  exitBonus: 250,
};

export function createRun(baseSeed) {
  return {
    baseSeed,
    levelNumber: 1,
    totalScore: 0,
    totalSteps: 0,
    totalSeconds: 0,
    finished: false,
  };
}

export function startLevel(run) {
  const level = buildLevel(run.levelNumber, run.baseSeed);
  const state = {
    run,
    level,
    player: { x: level.start.x, y: level.start.y, px: level.start.x, py: level.start.y },
    facing: 1, // EAST
    steps: 0,
    seconds: 0,
    keysHeld: 0,
    oilSecondsLeft: 0,
    hasCompass: false,
    explored: new Set(),
    visible: new Set(),
    lightLevel: new Map(),
    message: 'Find the emerald way out. Your lantern remembers where it has been.',
    messageUntil: 0,
    bumpAt: 0,
    bumpDir: -1,
    finishedLevel: false,
  };
  refreshVisibility(state);
  return state;
}

export function lightRadius(state) {
  return state.level.spec.lightRadius + (state.oilSecondsLeft > 0 ? 1.1 : 0);
}

// Recompute what the lantern reveals around the player and fold it into the
// explored map. Light is blocked by walls: a cell counts only when a sampled
// walk from the player's cell reaches it without crossing a standing wall.
export function refreshVisibility(state) {
  const { maze } = state.level;
  const radius = lightRadius(state);
  const visible = new Set();
  const lightLevel = new Map();
  const cx = state.player.x;
  const cy = state.player.y;
  const r = Math.ceil(radius);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (!maze.at(x, y)) continue;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > radius + 0.35) continue;
      if (!lineOfSight(maze, cx, cy, x, y)) continue;
      const key = cellKey(x, y);
      visible.add(key);
      lightLevel.set(key, Math.max(0, 1 - dist / (radius + 0.6)));
      state.explored.add(key);
    }
  }
  // The walls of visible cells matter for drawing, so mark neighbours of
  // visible floor as explored silhouettes too — but only the cells the light
  // actually spills onto are already in the set; walls are drawn from the
  // visible/explored cells' own wall flags.
  state.visible = visible;
  state.lightLevel = lightLevel;
}

function lineOfSight(maze, x0, y0, x1, y1) {
  if (x0 === x1 && y0 === y1) return true;
  const steps = Math.max(8, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 8));
  let prevX = x0;
  let prevY = y0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const fx = x0 + (x1 - x0) * t;
    const fy = y0 + (y1 - y0) * t;
    const cx = Math.floor(fx + 0.5);
    const cy = Math.floor(fy + 0.5);
    if (cx === prevX && cy === prevY) continue;
    // Moving into a diagonally adjacent cell crosses a corner; require at
    // least one of the two orthogonal neighbours to be enterable, so light
    // does not leak through pinched corners.
    if (cx !== prevX && cy !== prevY) {
      const sideA = canCross(maze, prevX, prevY, cx, prevY);
      const sideB = canCross(maze, prevX, prevY, prevX, cy);
      if (!sideA && !sideB) return false;
    } else if (!canCross(maze, prevX, prevY, cx, cy)) {
      return false;
    }
    prevX = cx;
    prevY = cy;
  }
  return true;
}

// Is the shared edge between two orthogonally adjacent cells open?
function canCross(maze, x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const cell = maze.at(x0, y0);
  if (!cell || !maze.at(x1, y1)) return false;
  for (let dir = 0; dir < 4; dir++) {
    if (STEP_X[dir] === dx && STEP_Y[dir] === dy) return !cell.walls[dir];
  }
  return false;
}

export function gateAt(state, x, y) {
  return state.level.gates.find((g) => g.x === x && g.y === y) || null;
}

// May the keeper enter cell (x, y) right now? A closed gate refuses unless a
// key is carried.
export function canEnter(state, x, y) {
  const gate = gateAt(state, x, y);
  if (gate && !gate.opened && state.keysHeld <= 0) return false;
  return true;
}

// The live score of the level in progress.
export function levelScore(state) {
  let score = SCORE.levelBase
    - Math.floor(state.seconds) * SCORE.perSecond
    - state.steps * SCORE.perStep;
  for (const k of state.level.keys) if (k.taken) score += SCORE.keyBonus;
  for (const o of state.level.oilFlasks) if (o.taken) score += SCORE.oilBonus;
  if (state.level.compass && state.level.compass.taken) score += SCORE.compassBonus;
  if (state.finishedLevel) score += SCORE.exitBonus;
  return Math.max(0, score);
}

export function exploredPercent(state) {
  const total = state.level.maze.width * state.level.maze.height;
  return Math.round((state.explored.size / total) * 100);
}

// Pickups waiting on the cell the keeper just entered.
export function collectAt(state, x, y, now) {
  const events = [];
  for (const k of state.level.keys) {
    if (!k.taken && k.x === x && k.y === y) {
      k.taken = true;
      state.keysHeld += 1;
      events.push('key');
      say(state, 'A brass key! It will open one locked gate.', now);
    }
  }
  for (const o of state.level.oilFlasks) {
    if (!o.taken && o.x === x && o.y === y) {
      o.taken = true;
      state.oilSecondsLeft += 30;
      events.push('oil');
      say(state, 'Lamp oil — your light burns wider for a while.', now);
    }
  }
  const c = state.level.compass;
  if (c && !c.taken && c.x === x && c.y === y) {
    c.taken = true;
    state.hasCompass = true;
    events.push('compass');
    say(state, 'The wayfinder compass! The way out is marked on your map now.', now);
  }
  return events;
}

export function say(state, text, now) {
  state.message = text;
  state.messageUntil = now + 4200;
}

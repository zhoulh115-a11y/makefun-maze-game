// maze.js — grows the labyrinth: a perfect maze carved by an iterative
// backtracker, then loosened with extra openings so most junctions offer a
// real choice of route instead of a single forced corridor.
//
// A maze is a grid of cells. Each cell records which of its four walls still
// stand: walls[N], walls[E], walls[S], walls[W]. Movement, lighting and
// pathfinding all read walls through the helpers at the bottom of this file.

import { createRng } from './rng.js';

export const NORTH = 0;
export const EAST = 1;
export const SOUTH = 2;
export const WEST = 3;

export const STEP_X = [0, 1, 0, -1];
export const STEP_Y = [-1, 0, 1, 0];
export const OPPOSITE = [SOUTH, WEST, NORTH, EAST];

export function cellKey(x, y) {
  return `${x},${y}`;
}

export function createMaze(width, height, seed, loopChance) {
  const rng = createRng(seed);
  const cells = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      cells.push({ x, y, walls: [true, true, true, true] });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? null : cells[y * width + x]);

  carvePassages(at, width, height, rng);
  knockDownExtraWalls(at, width, height, rng, loopChance);
  const deadEnds = cells.filter((c) => standingWallCount(c) === 3).map((c) => ({ x: c.x, y: c.y }));

  return { width, height, cells, at, deadEnds, rng };
}

// Iterative depth-first carving: visits every cell exactly once, which makes
// the maze "perfect" — one route between any two cells before loops are added.
function carvePassages(at, width, height, rng) {
  const visited = new Set(['0,0']);
  const stack = [at(0, 0)];
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = [];
    for (let dir = 0; dir < 4; dir++) {
      const nx = cell.x + STEP_X[dir];
      const ny = cell.y + STEP_Y[dir];
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (!visited.has(cellKey(nx, ny))) options.push(dir);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = rng.pick(options);
    const next = at(cell.x + STEP_X[dir], cell.y + STEP_Y[dir]);
    cell.walls[dir] = false;
    next.walls[OPPOSITE[dir]] = false;
    visited.add(cellKey(next.x, next.y));
    stack.push(next);
  }
}

// Remove a sprinkling of the walls that remain, preferring walls whose removal
// joins two corridors (never the outer border). Each loop is a second way
// round — and a way for a locked door to gate a shortcut instead of the only
// road.
function knockDownExtraWalls(at, width, height, rng, loopChance) {
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = at(x, y);
      for (const dir of [EAST, SOUTH]) {
        if (!cell.walls[dir]) continue;
        const nx = x + STEP_X[dir];
        const ny = y + STEP_Y[dir];
        if (nx >= width || ny >= height) continue;
        if (rng.chance(loopChance)) {
          cell.walls[dir] = false;
          at(nx, ny).walls[OPPOSITE[dir]] = false;
        }
      }
    }
  }
}

export function standingWallCount(cell) {
  let n = 0;
  for (const w of cell.walls) if (w) n++;
  return n;
}

// Can a traveller step from (x, y) in direction dir? A locked gate standing on
// the destination cell blocks the step unless it has been opened; the caller
// decides what "opened" means through the canPassGate callback.
export function canStep(maze, x, y, dir, canPassGate) {
  const cell = maze.at(x, y);
  if (!cell || cell.walls[dir]) return false;
  const nx = x + STEP_X[dir];
  const ny = y + STEP_Y[dir];
  if (!maze.at(nx, ny)) return false;
  if (canPassGate && !canPassGate(nx, ny)) return false;
  return true;
}

// The directions open from a cell, ignoring gates (used for lighting and for
// the shape of corridors).
export function openDirections(maze, x, y) {
  const cell = maze.at(x, y);
  const dirs = [];
  if (!cell) return dirs;
  for (let dir = 0; dir < 4; dir++) {
    if (!cell.walls[dir] && maze.at(x + STEP_X[dir], y + STEP_Y[dir])) dirs.push(dir);
  }
  return dirs;
}

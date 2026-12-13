// pathfind.js — breadth-first search over the maze grid.
// Used for three jobs: finding the exit (the far end of the maze), walking the
// player to a clicked cell, and proving a dressed level can actually be
// finished before it is handed to the player.

import { STEP_X, STEP_Y, canStep, cellKey } from './maze.js';

// Shortest route from start to goal as a list of cells (goal last, start
// omitted), or null when no route exists. canPassGate(x, y) decides whether a
// gated cell may be entered.
export function findPath(maze, start, goal, canPassGate) {
  const prev = new Map();
  const seen = new Set([cellKey(start.x, start.y)]);
  const queue = [{ x: start.x, y: start.y }];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === goal.x && cur.y === goal.y) {
      const path = [];
      let node = cur;
      while (!(node.x === start.x && node.y === start.y)) {
        path.unshift({ x: node.x, y: node.y });
        node = prev.get(cellKey(node.x, node.y));
      }
      return path;
    }
    for (let dir = 0; dir < 4; dir++) {
      if (!canStep(maze, cur.x, cur.y, dir, canPassGate)) continue;
      const nx = cur.x + STEP_X[dir];
      const ny = cur.y + STEP_Y[dir];
      const key = cellKey(nx, ny);
      if (seen.has(key)) continue;
      seen.add(key);
      prev.set(key, cur);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

// Distance (in steps) from start to every reachable cell, gates ignored.
export function distanceMap(maze, start) {
  const dist = new Map([[cellKey(start.x, start.y), 0]]);
  const queue = [{ x: start.x, y: start.y }];
  while (queue.length > 0) {
    const cur = queue.shift();
    const d = dist.get(cellKey(cur.x, cur.y));
    for (let dir = 0; dir < 4; dir++) {
      if (!canStep(maze, cur.x, cur.y, dir, null)) continue;
      const nx = cur.x + STEP_X[dir];
      const ny = cur.y + STEP_Y[dir];
      const key = cellKey(nx, ny);
      if (dist.has(key)) continue;
      dist.set(key, d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

// The farthest cell from start: the natural home for the exit door.
export function farthestCell(maze, start) {
  const dist = distanceMap(maze, start);
  let best = { x: start.x, y: start.y };
  let bestDist = -1;
  for (const [key, d] of dist) {
    if (d > bestDist) {
      bestDist = d;
      const [x, y] = key.split(',').map(Number);
      best = { x, y };
    }
  }
  return { cell: best, distance: bestDist };
}

// Prove a level is finishable: search the state space of (position, keys
// carried, gates opened) and check the exit is reachable. Keys are generic —
// any brass key opens any gate, and opening a gate spends one key. This is
// the check levels.js runs before accepting a placement of gates and keys.
export function isSolvable(maze, start, exit, gates, keys) {
  const gateIndex = new Map(gates.map((g, i) => [cellKey(g.x, g.y), i]));
  const keyIndex = new Map(keys.map((k, i) => [cellKey(k.x, k.y), i]));
  const startKeys = keyIndex.has(cellKey(start.x, start.y)) ? 1 : 0;

  const stateKey = (x, y, held, opened, taken) => `${x},${y}|${held}|${opened}|${taken}`;
  const seen = new Set([stateKey(start.x, start.y, startKeys, 0, startKeys ? 1 << keyIndex.get(cellKey(start.x, start.y)) : 0)]);
  const queue = [{ x: start.x, y: start.y, held: startKeys, opened: 0, taken: startKeys ? 1 << keyIndex.get(cellKey(start.x, start.y)) : 0 }];

  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === exit.x && cur.y === exit.y) return true;
    for (let dir = 0; dir < 4; dir++) {
      // A gate cell may be entered when it is already open, or when a key is
      // carried to spend on it.
      const canPass = (nx, ny) => {
        const gi = gateIndex.get(cellKey(nx, ny));
        if (gi === undefined) return true;
        return (cur.opened & (1 << gi)) !== 0 || cur.held > 0;
      };
      if (!canStep(maze, cur.x, cur.y, dir, canPass)) continue;
      const nx = cur.x + STEP_X[dir];
      const ny = cur.y + STEP_Y[dir];
      let { held, opened, taken } = cur;
      const gi = gateIndex.get(cellKey(nx, ny));
      if (gi !== undefined && (opened & (1 << gi)) === 0) {
        held -= 1;
        opened |= 1 << gi;
      }
      const ki = keyIndex.get(cellKey(nx, ny));
      if (ki !== undefined && (taken & (1 << ki)) === 0) {
        taken |= 1 << ki;
        held += 1;
      }
      const key = stateKey(nx, ny, held, opened, taken);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ x: nx, y: ny, held, opened, taken });
    }
  }
  return false;
}

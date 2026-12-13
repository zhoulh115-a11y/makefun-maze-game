// levels.js — the five descents of The Lanternkeeper, and the dressing of
// each maze: where the exit glows, which corridors are barred by locked
// gates, and where brass keys, lamp oil and the wayfinder compass lie.
//
// Every level is bigger and darker than the one before: the maze grows, the
// lantern's reach shrinks, and more gates stand between the keeper and the
// way out. That is the difficulty curve the score is measured against.

import { createMaze, cellKey } from './maze.js';
import { distanceMap, farthestCell, findPath, isSolvable } from './pathfind.js';
import { seedForLevel } from './rng.js';

export const LEVELS = [
  { name: 'The Gatehouse Green', width: 13, height: 9, lightRadius: 4.6, gates: 0, oilFlasks: 1, compass: false, parSeconds: 45, loopChance: 0.06 },
  { name: 'Hedge of Whispers', width: 15, height: 11, lightRadius: 4.2, gates: 1, oilFlasks: 2, compass: true, parSeconds: 75, loopChance: 0.07 },
  { name: 'The Sunken Vaults', width: 19, height: 13, lightRadius: 3.9, gates: 2, oilFlasks: 2, compass: true, parSeconds: 110, loopChance: 0.08 },
  { name: 'Gallery of Embers', width: 21, height: 15, lightRadius: 3.6, gates: 2, oilFlasks: 3, compass: true, parSeconds: 145, loopChance: 0.09 },
  { name: 'The Deepest Dark', width: 25, height: 17, lightRadius: 3.3, gates: 3, oilFlasks: 3, compass: true, parSeconds: 190, loopChance: 0.10 },
];

// Build a fully dressed level, retrying with fresh seeds until the placement
// of gates and keys is provably finishable (see pathfind.isSolvable).
export function buildLevel(levelNumber, baseSeed) {
  const spec = LEVELS[levelNumber - 1];
  const start = { x: 0, y: 0 };
  for (let attempt = 0; attempt < 60; attempt++) {
    const seed = seedForLevel(baseSeed, levelNumber * 131 + attempt);
    const maze = createMaze(spec.width, spec.height, seed, spec.loopChance);
    const exit = farthestCell(maze, start).cell;
    const dressed = dressMaze(maze, spec, start, exit);
    if (!dressed) continue;
    if (!isSolvable(maze, start, exit, dressed.gates, dressed.keys)) continue;
    return { spec, maze, start, exit, ...dressed };
  }
  // Extremely defensive fallback: an undressed maze is always finishable.
  const maze = createMaze(spec.width, spec.height, seedForLevel(baseSeed, levelNumber), spec.loopChance);
  const exit = farthestCell(maze, start).cell;
  return { spec, maze, start, exit, gates: [], keys: [], oilFlasks: [], compass: null };
}

// Place gates on the true route to the exit (so they matter), keys in dead
// ends on the keeper's side of the first gate, oil anywhere off the start,
// and the compass down a side branch.
function dressMaze(maze, spec, start, exit) {
  const rng = maze.rng;
  const solution = findPath(maze, start, exit, null);
  if (!solution || solution.length < 6) return null;
  const dist = distanceMap(maze, start);
  const taken = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y)]);

  // Gates: spread along the middle of the solution path.
  const gates = [];
  if (spec.gates > 0) {
    const from = Math.floor(solution.length * 0.3);
    const to = Math.floor(solution.length * 0.85);
    const span = Math.max(1, to - from);
    for (let i = 0; i < spec.gates; i++) {
      const idx = from + Math.floor(((i + 0.5) / spec.gates) * span);
      const cell = solution[Math.min(idx, solution.length - 2)];
      if (!cell || taken.has(cellKey(cell.x, cell.y))) return null;
      taken.add(cellKey(cell.x, cell.y));
      gates.push({ x: cell.x, y: cell.y, opened: false });
    }
  }
  const firstGateDist = gates.length > 0 ? Math.min(...gates.map((g) => dist.get(cellKey(g.x, g.y)))) : Infinity;

  // Keys: dead ends strictly nearer than the first gate, so a key is always
  // earnable before it is needed.
  const keyCells = maze.deadEnds.filter(
    (c) => !taken.has(cellKey(c.x, c.y)) && dist.get(cellKey(c.x, c.y)) < firstGateDist && dist.get(cellKey(c.x, c.y)) > 2,
  );
  if (keyCells.length < spec.gates) return null;
  const keys = [];
  for (let i = 0; i < spec.gates; i++) {
    const cell = keyCells.splice(rng.nextInt(keyCells.length), 1)[0];
    taken.add(cellKey(cell.x, cell.y));
    keys.push({ x: cell.x, y: cell.y, taken: false });
  }

  // Lamp oil: any floor cell a fair walk from the start.
  const oilFlasks = [];
  const floorCells = maze.cells.filter(
    (c) => !taken.has(cellKey(c.x, c.y)) && dist.get(cellKey(c.x, c.y)) >= 3,
  );
  for (let i = 0; i < spec.oilFlasks && floorCells.length > 0; i++) {
    const cell = floorCells.splice(rng.nextInt(floorCells.length), 1)[0];
    taken.add(cellKey(cell.x, cell.y));
    oilFlasks.push({ x: cell.x, y: cell.y, taken: false });
  }

  // The wayfinder compass: a side branch off the solution, when the level
  // carries one.
  let compass = null;
  if (spec.compass) {
    const offPath = maze.deadEnds.filter((c) => !taken.has(cellKey(c.x, c.y)) && dist.get(cellKey(c.x, c.y)) >= 4);
    if (offPath.length > 0) {
      const cell = rng.pick(offPath);
      taken.add(cellKey(cell.x, cell.y));
      compass = { x: cell.x, y: cell.y, taken: false };
    }
  }

  return { gates, keys, oilFlasks, compass };
}

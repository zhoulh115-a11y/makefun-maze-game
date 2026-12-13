// rng.js — a small seeded random number generator (mulberry32).
// Every maze in The Lanternkeeper is grown from a seed, so a level plays the
// same for everyone and the screenshot scenes are reproducible.

export function createRng(seed) {
  let state = seed >>> 0;
  if (state === 0) state = 0x9e3779b9;

  function nextFloat() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function nextInt(bound) {
    return Math.floor(nextFloat() * bound);
  }

  function pick(list) {
    return list[nextInt(list.length)];
  }

  function chance(probability) {
    return nextFloat() < probability;
  }

  return { nextFloat, nextInt, pick, chance };
}

// Mix a base seed with a level number so each level is its own maze.
export function seedForLevel(baseSeed, levelNumber) {
  let h = (baseSeed >>> 0) ^ Math.imul(levelNumber + 1, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

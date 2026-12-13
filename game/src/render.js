// render.js — everything the player sees: the lantern-lit maze view, the
// explored map on the sidebar, and the little drawings for keys, oil flasks,
// the compass, locked gates and the emerald way out.
//
// The palette is deliberate: ink-dark stone, warm lantern amber where the
// light falls, and a single emerald reserved for the exit so the way out is
// always the brightest green thing on the screen.

import { NORTH, EAST, SOUTH, WEST, cellKey } from './maze.js';

export const TILE = 44;

const COLORS = {
  background: '#0b0e14',
  floorDim: '#1c2431',
  floorLit: '#3d4c63',
  floorPlayer: '#54678a',
  wallDim: '#39465c',
  wallLit: '#8fa3c4',
  amber: '#ffb545',
  amberSoft: 'rgba(255, 181, 69, 0.16)',
  keyGold: '#ffd23e',
  oilOrange: '#ff8c42',
  gateWood: '#7a4a2b',
  gateIron: '#2b2f36',
  exit: '#2ee6a8',
  exitDeep: '#0d7a56',
  player: '#ffe9b0',
  playerCloak: '#2e6f8e',
  pathDot: 'rgba(255, 233, 176, 0.55)',
};

// Where the camera sits: the view follows the keeper, clamped so the maze
// never slides off the canvas. Returned offsets are in pixels.
export function computeCamera(state, viewWidth, viewHeight) {
  const { maze } = state.level;
  const mazePxW = maze.width * TILE;
  const mazePxH = maze.height * TILE;
  const focusX = (state.player.px + 0.5) * TILE;
  const focusY = (state.player.py + 0.5) * TILE;
  let ox = focusX - viewWidth / 2;
  let oy = focusY - viewHeight / 2;
  // ox/oy are the maze-space coordinates of the view's top-left corner, so a
  // maze smaller than the view centres by going negative.
  ox = mazePxW <= viewWidth ? (mazePxW - viewWidth) / 2 : clamp(ox, 0, mazePxW - viewWidth);
  oy = mazePxH <= viewHeight ? (mazePxH - viewHeight) / 2 : clamp(oy, 0, mazePxH - viewHeight);
  return { ox, oy };
}

export function cellFromPixel(state, viewWidth, viewHeight, px, py) {
  const cam = computeCamera(state, viewWidth, viewHeight);
  const x = Math.floor((px + cam.ox) / TILE);
  const y = Math.floor((py + cam.oy) / TILE);
  if (!state.level.maze.at(x, y)) return null;
  return { x, y };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) + (((pb >> 16) & 255) - ((pa >> 16) & 255)) * t);
  const g = Math.round(((pa >> 8) & 255) + (((pb >> 8) & 255) - ((pa >> 8) & 255)) * t);
  const bl = Math.round((pa & 255) + ((pb & 255) - (pa & 255)) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

export function drawScene(ctx, state, viewWidth, viewHeight, now) {
  const { maze, exit } = state.level;
  const cam = computeCamera(state, viewWidth, viewHeight);
  let shakeX = 0;
  let shakeY = 0;
  if (now - state.bumpAt < 160 && state.bumpDir >= 0) {
    const k = (1 - (now - state.bumpAt) / 160) * 4;
    shakeX = [0, 1, 0, -1][state.bumpDir] * k;
    shakeY = [-1, 0, 1, 0][state.bumpDir] * k;
  }

  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, viewWidth, viewHeight);
  ctx.save();
  ctx.translate(-cam.ox + shakeX, -cam.oy + shakeY);

  drawFloors(ctx, state);
  drawItems(ctx, state, now);
  drawExit(ctx, state, exit, now);
  drawWalls(ctx, state);
  drawPathDots(ctx, state);
  drawPlayer(ctx, state, now);
  drawLanternGlow(ctx, state, now);

  ctx.restore();
  if (state.hasCompass) drawCompassArrow(ctx, state, viewWidth, viewHeight, cam, now);
}

function cellBrightness(state, x, y) {
  const key = cellKey(x, y);
  if (!state.explored.has(key)) return -1;
  const lit = state.lightLevel.get(key);
  return lit === undefined ? 0 : lit;
}

function drawFloors(ctx, state) {
  const { maze } = state.level;
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const b = cellBrightness(state, x, y);
      if (b < 0) continue;
      const base = mix(COLORS.floorDim, COLORS.floorLit, Math.min(1, b * 1.15));
      ctx.fillStyle = state.player.x === x && state.player.y === y ? mix(base, COLORS.floorPlayer, 0.5) : base;
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      // A faint chequer so corridors read as flagstones, not flat colour.
      if ((x + y) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
        ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      }
    }
  }
}

function drawWalls(ctx, state) {
  const { maze } = state.level;
  ctx.lineCap = 'round';
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const b = cellBrightness(state, x, y);
      if (b < 0) continue;
      const cell = maze.at(x, y);
      ctx.strokeStyle = mix(COLORS.wallDim, COLORS.wallLit, Math.min(1, b * 1.2));
      ctx.lineWidth = Math.max(3, TILE * 0.14);
      const px = x * TILE;
      const py = y * TILE;
      ctx.beginPath();
      if (cell.walls[NORTH]) { ctx.moveTo(px, py); ctx.lineTo(px + TILE, py); }
      if (cell.walls[SOUTH]) { ctx.moveTo(px, py + TILE); ctx.lineTo(px + TILE, py + TILE); }
      if (cell.walls[WEST]) { ctx.moveTo(px, py); ctx.lineTo(px, py + TILE); }
      if (cell.walls[EAST]) { ctx.moveTo(px + TILE, py); ctx.lineTo(px + TILE, py + TILE); }
      ctx.stroke();
    }
  }
}

function drawItems(ctx, state, now) {
  const t = now / 1000;
  for (const key of state.level.keys) {
    if (key.taken || !state.explored.has(cellKey(key.x, key.y))) continue;
    drawKey(ctx, key.x, key.y, t);
  }
  for (const oil of state.level.oilFlasks) {
    if (oil.taken || !state.explored.has(cellKey(oil.x, oil.y))) continue;
    drawOilFlask(ctx, oil.x, oil.y, t);
  }
  const compass = state.level.compass;
  if (compass && !compass.taken && state.explored.has(cellKey(compass.x, compass.y))) {
    drawCompass(ctx, compass.x, compass.y, t);
  }
  for (const gate of state.level.gates) {
    if (gate.opened) continue;
    if (!state.explored.has(cellKey(gate.x, gate.y))) continue;
    drawGate(ctx, gate.x, gate.y);
  }
}

// A small brass key: ring and toothed stem, bobbing gently.
function drawKey(ctx, x, y, t) {
  const cx = (x + 0.5) * TILE;
  const cy = (y + 0.5) * TILE + Math.sin(t * 2.4 + x) * 2;
  ctx.strokeStyle = COLORS.keyGold;
  ctx.fillStyle = COLORS.keyGold;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(cx - 6, cy, 5.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 1.5, cy + 3.5);
  ctx.lineTo(cx + 11, cy + 10);
  ctx.stroke();
  ctx.fillRect(cx + 6, cy + 8, 3.4, 6);
  ctx.fillRect(cx + 10.5, cy + 11, 3.4, 5);
}

// A flask of lamp oil: rounded bottle with a flame-orange fill.
function drawOilFlask(ctx, x, y, t) {
  const cx = (x + 0.5) * TILE;
  const cy = (y + 0.5) * TILE + Math.sin(t * 2 + y * 1.7) * 1.6;
  ctx.fillStyle = '#20242c';
  ctx.strokeStyle = '#9fb4d8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cx - 7, cy - 10, 14, 20, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.oilOrange;
  ctx.beginPath();
  ctx.roundRect(cx - 4.5, cy - 1, 9, 8.5, 3);
  ctx.fill();
  ctx.fillStyle = '#ffd9a0';
  ctx.fillRect(cx - 2, cy - 13, 4, 4);
}

// The wayfinder compass: a brass ring with a needle that already leans
// toward the exit.
function drawCompass(ctx, x, y, t) {
  const cx = (x + 0.5) * TILE;
  const cy = (y + 0.5) * TILE;
  ctx.strokeStyle = COLORS.keyGold;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.stroke();
  const ang = t * 0.8;
  ctx.strokeStyle = COLORS.exit;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(ang) * 6, cy - Math.sin(ang) * 6);
  ctx.lineTo(cx + Math.cos(ang) * 7, cy + Math.sin(ang) * 7);
  ctx.stroke();
}

// A locked gate fills its cell: wooden slats, iron bands, and a padlock.
function drawGate(ctx, x, y) {
  const px = x * TILE;
  const py = y * TILE;
  const pad = 3;
  ctx.fillStyle = COLORS.gateWood;
  ctx.fillRect(px + pad, py + pad, TILE - pad * 2, TILE - pad * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  for (let i = 1; i < 4; i++) ctx.fillRect(px + pad + i * ((TILE - pad * 2) / 4) - 1, py + pad, 2, TILE - pad * 2);
  ctx.fillStyle = COLORS.gateIron;
  ctx.fillRect(px + pad, py + 8, TILE - pad * 2, 5);
  ctx.fillRect(px + pad, py + TILE - 13, TILE - pad * 2, 5);
  // Padlock.
  ctx.strokeStyle = COLORS.keyGold;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(px + TILE / 2, py + TILE / 2 - 2, 5, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = COLORS.keyGold;
  ctx.fillRect(px + TILE / 2 - 6, py + TILE / 2 - 2, 12, 10);
  ctx.fillStyle = COLORS.gateIron;
  ctx.beginPath();
  ctx.arc(px + TILE / 2, py + TILE / 2 + 2.5, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

// The way out: an emerald doorway with light spilling from it, pulsing so it
// can be spotted the moment the lantern reveals it.
function drawExit(ctx, state, exit, now) {
  if (!state.explored.has(cellKey(exit.x, exit.y))) return;
  const px = exit.x * TILE;
  const py = exit.y * TILE;
  const pulse = 0.72 + 0.28 * Math.sin(now / 320);
  const grad = ctx.createRadialGradient(px + TILE / 2, py + TILE / 2, 4, px + TILE / 2, py + TILE / 2, TILE * 0.95);
  grad.addColorStop(0, `rgba(46, 230, 168, ${0.5 * pulse})`);
  grad.addColorStop(1, 'rgba(46, 230, 168, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(px - TILE / 2, py - TILE / 2, TILE * 2, TILE * 2);
  ctx.fillStyle = COLORS.exitDeep;
  ctx.beginPath();
  ctx.roundRect(px + 7, py + 5, TILE - 14, TILE - 8, 6);
  ctx.fill();
  ctx.fillStyle = COLORS.exit;
  ctx.globalAlpha = 0.55 + 0.45 * pulse;
  ctx.beginPath();
  ctx.roundRect(px + 12, py + 10, TILE - 24, TILE - 18, 4);
  ctx.fill();
  ctx.globalAlpha = 1;
  // A small rising chevron: the universal "way out" mark.
  ctx.strokeStyle = '#eafff6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(px + TILE / 2 - 7, py + TILE / 2 + 5);
  ctx.lineTo(px + TILE / 2, py + TILE / 2 - 4);
  ctx.lineTo(px + TILE / 2 + 7, py + TILE / 2 + 5);
  ctx.stroke();
}

function drawPathDots(ctx, state) {
  if (!state.pathQueue || state.pathQueue.length === 0) return;
  ctx.fillStyle = COLORS.pathDot;
  for (const cell of state.pathQueue) {
    ctx.beginPath();
    ctx.arc((cell.x + 0.5) * TILE, (cell.y + 0.5) * TILE, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The keeper: a cloaked figure carrying the lantern, drawn as a warm figure
// with a hood; a small nose of light shows the facing.
function drawPlayer(ctx, state, now) {
  const cx = (state.player.px + 0.5) * TILE;
  const cy = (state.player.py + 0.5) * TILE;
  const bob = Math.sin(now / 180) * (state.moving ? 1.6 : 0.7);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 13, 11, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.playerCloak;
  ctx.beginPath();
  ctx.arc(cx, cy + bob, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.player;
  ctx.beginPath();
  ctx.arc(cx, cy - 2 + bob, 6.4, 0, Math.PI * 2);
  ctx.fill();
  // The lantern itself, held toward the facing side.
  const fx = [0, 1, 0, -1][state.facing];
  const fy = [-1, 0, 1, 0][state.facing];
  ctx.fillStyle = COLORS.amber;
  ctx.beginPath();
  ctx.arc(cx + fx * 10, cy + fy * 10 + bob, 4.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawLanternGlow(ctx, state, now) {
  const cx = (state.player.px + 0.5) * TILE;
  const cy = (state.player.py + 0.5) * TILE;
  const flicker = 1 + Math.sin(now / 90) * 0.015 + Math.sin(now / 37) * 0.01;
  const radiusPx = (state.level.spec.lightRadius + (state.oilSecondsLeft > 0 ? 1.1 : 0)) * TILE * flicker;
  const grad = ctx.createRadialGradient(cx, cy, radiusPx * 0.25, cx, cy, radiusPx);
  grad.addColorStop(0, 'rgba(255, 190, 90, 0.20)');
  grad.addColorStop(0.7, 'rgba(255, 170, 70, 0.07)');
  grad.addColorStop(1, 'rgba(255, 170, 70, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(cx - radiusPx, cy - radiusPx, radiusPx * 2, radiusPx * 2);
}

// With the compass carried, an emerald arrow rides the edge of the view and
// leans toward the exit, wherever it is.
function drawCompassArrow(ctx, state, viewWidth, viewHeight, cam, now) {
  const { exit } = state.level;
  const playerPx = { x: (state.player.px + 0.5) * TILE - cam.ox, y: (state.player.py + 0.5) * TILE - cam.oy };
  const exitPx = { x: (exit.x + 0.5) * TILE - cam.ox, y: (exit.y + 0.5) * TILE - cam.oy };
  if (exitPx.x >= 0 && exitPx.x <= viewWidth && exitPx.y >= 0 && exitPx.y <= viewHeight) return;
  const ang = Math.atan2(exitPx.y - playerPx.y, exitPx.x - playerPx.x);
  const margin = 30;
  const ax = clamp(playerPx.x + Math.cos(ang) * 90, margin, viewWidth - margin);
  const ay = clamp(playerPx.y + Math.sin(ang) * 90, margin, viewHeight - margin);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(ang);
  ctx.fillStyle = COLORS.exit;
  ctx.globalAlpha = 0.75 + 0.25 * Math.sin(now / 300);
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(-8, -8);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- minimap
// The map on the sidebar: every explored cell is drawn in, walls and all, so
// the map visibly fills as the keeper walks. The exit shows once it has been
// seen — or at once, when the compass is carried.

export function drawMinimap(ctx, state, width, height) {
  const { maze, exit } = state.level;
  ctx.fillStyle = '#0d1119';
  ctx.fillRect(0, 0, width, height);
  const cell = Math.max(3, Math.floor(Math.min(width / maze.width, height / maze.height)));
  const ox = Math.floor((width - cell * maze.width) / 2);
  const oy = Math.floor((height - cell * maze.height) / 2);

  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const key = cellKey(x, y);
      if (!state.explored.has(key)) continue;
      const lit = state.visible.has(key);
      ctx.fillStyle = lit ? '#5a6f92' : '#33415a';
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    }
  }
  ctx.strokeStyle = '#131a26';
  ctx.lineWidth = 1;
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      if (!state.explored.has(cellKey(x, y))) continue;
      const c = maze.at(x, y);
      const px = ox + x * cell;
      const py = oy + y * cell;
      ctx.beginPath();
      if (c.walls[NORTH]) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (c.walls[SOUTH]) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (c.walls[WEST]) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (c.walls[EAST]) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      ctx.stroke();
    }
  }

  const dot = (x, y, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const k of state.level.keys) if (!k.taken && state.explored.has(cellKey(k.x, k.y))) dot(k.x, k.y, COLORS.keyGold, Math.max(1.6, cell * 0.22));
  for (const g of state.level.gates) if (!g.opened && state.explored.has(cellKey(g.x, g.y))) {
    ctx.fillStyle = '#a4552f';
    ctx.fillRect(ox + g.x * cell + 1, oy + g.y * cell + 1, cell - 2, cell - 2);
  }
  if (state.explored.has(cellKey(exit.x, exit.y)) || state.hasCompass) {
    ctx.fillStyle = COLORS.exit;
    const s = Math.max(3, cell - 1);
    ctx.fillRect(ox + exit.x * cell + (cell - s) / 2, oy + exit.y * cell + (cell - s) / 2, s, s);
  }
  dot(state.player.x, state.player.y, '#ffffff', Math.max(2, cell * 0.3));
  ctx.strokeStyle = COLORS.amber;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(ox + (state.player.x + 0.5) * cell, oy + (state.player.y + 0.5) * cell, Math.max(2.6, cell * 0.42), 0, Math.PI * 2);
  ctx.stroke();
}

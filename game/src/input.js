// input.js — keyboard and mouse control.
// Arrow keys and WASD steer the keeper (the last direction pressed is kept,
// so holding or tapping ahead feels instant). Clicking a corridor the map
// already knows walks the keeper there along the shortest explored route.

import { NORTH, EAST, SOUTH, WEST } from './maze.js';

const KEY_DIRECTIONS = new Map([
  ['ArrowUp', NORTH],
  ['KeyW', NORTH],
  ['ArrowRight', EAST],
  ['KeyD', EAST],
  ['ArrowDown', SOUTH],
  ['KeyS', SOUTH],
  ['ArrowLeft', WEST],
  ['KeyA', WEST],
]);

export function attachInput({ onDirection, onRestart, onCellClick, onAnyKey }) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat && !KEY_DIRECTIONS.has(event.code)) return;
    onAnyKey();
    const dir = KEY_DIRECTIONS.get(event.code);
    if (dir !== undefined) {
      event.preventDefault();
      onDirection(dir);
      return;
    }
    if (event.code === 'KeyR') onRestart();
  });

  return {
    // Convert a click on the main canvas into a maze cell, using the same
    // camera maths as the renderer (which supplies the callback).
    bindCanvas(canvas, toCell) {
      canvas.addEventListener('pointerdown', (event) => {
        onAnyKey();
        const rect = canvas.getBoundingClientRect();
        const px = (event.clientX - rect.left) * (canvas.width / rect.width);
        const py = (event.clientY - rect.top) * (canvas.height / rect.height);
        const cell = toCell(px, py);
        if (cell) onCellClick(cell.x, cell.y);
      });
    },
  };
}

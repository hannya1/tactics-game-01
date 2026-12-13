// Pointer and keyboard input: letterbox-aware coordinate mapping,
// button hit-testing against render.js's registry, tile clicks and
// hover, plus the keyboard cursor scheme.

import { BOARD, VIEW } from './config.js';

export function attachInput(canvas, hooks) {
  function toGame(ev) {
    const scale = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
    const ox = (window.innerWidth - VIEW.w * scale) / 2;
    const oy = (window.innerHeight - VIEW.h * scale) / 2;
    return { x: (ev.clientX - ox) / scale, y: (ev.clientY - oy) / scale };
  }

  function tileAt(pos) {
    const x = Math.floor((pos.x - BOARD.x) / BOARD.tile);
    const y = Math.floor((pos.y - BOARD.y) / BOARD.tile);
    if (x < 0 || y < 0 || x >= BOARD.cols || y >= BOARD.rows) return null;
    return { x, y };
  }

  canvas.addEventListener('pointermove', (ev) => {
    const pos = toGame(ev);
    hooks.onHover(pos, tileAt(pos));
  });

  canvas.addEventListener('pointerdown', (ev) => {
    const pos = toGame(ev);
    const list = hooks.buttons();
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      if (pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h) {
        hooks.onButton(b.id, b.data);
        return;
      }
    }
    const tile = tileAt(pos);
    if (tile) hooks.onTile(tile.x, tile.y);
  });

  window.addEventListener('keydown', (ev) => {
    const k = ev.key.toLowerCase();
    const moves = {
      arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
      arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    };
    if (moves[k]) {
      hooks.onKey(`cursor:${moves[k][0]},${moves[k][1]}`);
      ev.preventDefault();
    } else if (k === 'enter') hooks.onKey('confirm');
    else if (k === ' ') { hooks.onKey('wait'); ev.preventDefault(); }
    else if (k === 'escape') hooks.onKey('cancel');
    else if (k === 'h') hooks.onKey('help');
    else if (k === 'm') hooks.onKey('mute');
  });
}

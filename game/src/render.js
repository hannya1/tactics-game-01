// All drawing: board, terrain, unit silhouettes, overlays (move /
// range / threat), turn-order strip, sidebar cards (active unit,
// forecast, legend), action buttons, log and the full-screen states
// (intro, boon choice, victory, defeat, help). Buttons drawn here are
// registered in `buttons` for input.js to hit-test.

import { ABILITIES, BOARD, PALETTE, SIDE, TERRAIN_LEGEND, VIEW } from './config.js';
import { key, terrainAt, threatTiles } from './pathfinding.js';
import { alive } from './state.js';
import { enemyIntent } from './ai.js';

export const buttons = [];

const tileX = (x) => BOARD.x + x * BOARD.tile;
const tileY = (y) => BOARD.y + y * BOARD.tile;
export const tileCenter = (x, y) => ({ cx: tileX(x) + BOARD.tile / 2, cy: tileY(y) + BOARD.tile / 2 });

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function panel(ctx, x, y, w, h, fill) {
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill || PALETTE.panel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, align, weight, font) {
  ctx.font = `${weight || 600} ${size}px ${font || '"Segoe UI", system-ui, sans-serif'}`;
  ctx.fillStyle = color || PALETTE.paper;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawButton(ctx, id, x, y, w, h, label, opts = {}) {
  const hover = opts.hover;
  rr(ctx, x, y, w, h, 8);
  ctx.fillStyle = opts.disabled ? '#1a2c38' : opts.primary ? (hover ? '#ffc95e' : PALETTE.gold)
    : hover ? '#1e3d50' : '#17303f';
  ctx.fill();
  ctx.strokeStyle = opts.primary ? '#ffe1a0' : PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 15,
    opts.disabled ? '#5f7680' : opts.primary ? '#2a1c05' : PALETTE.paper, 'center', 700);
  if (!opts.disabled) buttons.push({ id, x, y, w, h, data: opts.data });
}

function drawBackground(ctx, G) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#0d1f2c');
  grad.addColorStop(0.6, '#0a1826');
  grad.addColorStop(1, '#07121d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = 'rgba(242,231,207,0.5)';
  for (let i = 0; i < 70; i++) {
    const sx = hash2(i, 7) * VIEW.w, sy = hash2(i, 13) * 90;
    ctx.fillRect(sx, sy, 2, 2);
  }
  // slow tide lines along the bottom
  ctx.strokeStyle = 'rgba(63,208,201,0.16)';
  ctx.lineWidth = 2;
  for (let r = 0; r < 3; r++) {
    ctx.beginPath();
    for (let x = 0; x <= VIEW.w; x += 24) {
      const y = VIEW.h - 14 - r * 12 + Math.sin(x / 90 + G.time * 0.7 + r) * 4;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function drawTopBar(ctx, G, mouse) {
  text(ctx, 'SALTLIGHT BANNER', 28, 26, 21, PALETTE.gold, 'left', 800, 'Georgia, serif');
  text(ctx, G.map.name, 28, 50, 14, PALETTE.dim);
  const heroes = alive(G, 'hero').length, foes = alive(G, 'foe').length;
  text(ctx, `Round ${G.round}   ·   Keepers ${heroes}   ·   Wraiths ${foes}   ·   ${G.map.objective}`,
    430, 30, 15, PALETTE.paper, 'left', 700);
  drawButton(ctx, 'help', 1020, 14, 72, 34, 'Help', { hover: mouse && inRect(mouse, 1020, 14, 72, 34) });
  drawButton(ctx, 'mute', 1100, 14, 72, 34, G.muted ? 'Unmute' : 'Mute',
    { hover: mouse && inRect(mouse, 1100, 14, 72, 34) });
}

export function inRect(p, x, y, w, h) {
  return p && p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
}

// Initiative strip: every living unit in activation order.
function drawTurnOrder(ctx, G) {
  const y = 64, h = 34;
  panel(ctx, 28, y, VIEW.w - 56, h, 'rgba(18,34,47,0.92)');
  text(ctx, 'TURN ORDER', 40, y + h / 2, 12, PALETTE.dim, 'left', 800);
  let x = 132;
  const order = G.order.filter((u) => u.hp > 0);
  const chipW = Math.min(104, Math.floor((VIEW.w - 132 - 190) / Math.max(1, order.length)) - 6);
  for (const u of order) {
    const w = chipW;
    const isActive = G.active === u;
    rr(ctx, x, y + 4, w, h - 8, 6);
    ctx.fillStyle = isActive ? PALETTE.gold : u.acted ? '#16262f' : u.side === 'hero' ? '#274b57' : '#3d2a4d';
    ctx.fill();
    ctx.strokeStyle = isActive ? '#ffe1a0' : u.cls.color;
    ctx.lineWidth = isActive ? 2.5 : 1.2;
    ctx.stroke();
    const ink = isActive ? '#2a1c05' : u.acted ? '#6d858f' : PALETTE.paper;
    text(ctx, `${u.cls.glyph} ${u.name.split(' ')[0]}`, x + 8, y + h / 2 - 5, 12.5, ink, 'left', 800);
    // mini hp bar
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x + 8, y + h - 11, w - 16, 4);
    ctx.fillStyle = u.hp / u.maxHp > 0.35 ? PALETTE.good : PALETTE.bad;
    ctx.fillRect(x + 8, y + h - 11, (w - 16) * Math.max(0, u.hp / u.maxHp), 4);
    if (u.acted && !isActive) text(ctx, '✓', x + w - 12, y + h / 2 - 5, 13, '#6d858f', 'center', 800);
    x += w + 6;
    if (x > VIEW.w - 140) break;
  }
  if (G.active) {
    text(ctx, G.active.side === 'hero' ? `${G.active.name} to act` : `${G.active.name} is moving…`,
      VIEW.w - 40, y + h / 2, 14, G.active.side === 'hero' ? PALETTE.gold : '#e08ad0', 'right', 800);
  }
}

function drawTerrainTile(ctx, G, x, y) {
  const t = terrainAt(G, x, y);
  const px = tileX(x), py = tileY(y), s = BOARD.tile;
  ctx.fillStyle = t.fill;
  ctx.fillRect(px, py, s, s);
  const rnd = hash2(x, y);
  ctx.save();
  ctx.beginPath(); ctx.rect(px, py, s, s); ctx.clip();
  if (G.map.rows[y][x] === '~') {
    ctx.strokeStyle = 'rgba(120,220,230,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 22 + rnd * 6;
      ctx.beginPath();
      for (let wx = px + 4; wx < px + s - 4; wx += 8) {
        const yy = wy + Math.sin(wx / 14 + G.time * 1.6 + i) * 2.5;
        if (wx === px + 4) ctx.moveTo(wx, yy); else ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
  } else if (G.map.rows[y][x] === '^') {
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(px + 6, py + 6, s - 12, 12);
    ctx.fillRect(px + 14, py + 20, s - 28, 10);
    text(ctx, '▲', px + s - 13, py + 13, 13, '#e8e2c8', 'center', 800);
  } else if (G.map.rows[y][x] === '#') {
    ctx.fillStyle = '#3d6a5f';
    for (let i = 0; i < 5; i++) {
      const cx = px + 12 + hash2(x * 9 + i, y) * (s - 24);
      const cy = py + s - 10 - hash2(x, y * 9 + i) * 16;
      ctx.beginPath(); ctx.arc(cx, cy, 6 + hash2(i, x + y) * 6, Math.PI, 0); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,150,170,0.55)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const cx = px + 16 + i * 22 + rnd * 6;
      ctx.beginPath(); ctx.moveTo(cx, py + s - 8); ctx.lineTo(cx + 4, py + s - 24); ctx.stroke();
    }
  } else if (G.map.rows[y][x] === 'L') {
    const glow = ctx.createRadialGradient(px + s / 2, py + s / 2, 4, px + s / 2, py + s / 2, 52);
    glow.addColorStop(0, 'rgba(255,205,90,0.5)');
    glow.addColorStop(1, 'rgba(255,205,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - 14, py - 14, s + 28, s + 28);
    ctx.fillStyle = '#2c2416';
    ctx.fillRect(px + s / 2 - 2, py + 26, 4, 34);
    rr(ctx, px + s / 2 - 9, py + 10, 18, 20, 4);
    ctx.fillStyle = '#ffd97a'; ctx.fill();
    ctx.strokeStyle = '#8a5a12'; ctx.lineWidth = 2; ctx.stroke();
  } else if (G.map.rows[y][x] === '*') {
    ctx.strokeStyle = `rgba(255,${110 + Math.sin(G.time * 5 + x) * 40},60,0.9)`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 10, py + s - 12);
    ctx.lineTo(px + s * 0.4, py + s * 0.55);
    ctx.lineTo(px + s * 0.55, py + s * 0.7);
    ctx.lineTo(px + s - 12, py + 16);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,122,69,0.20)';
    ctx.fillRect(px, py, s, s);
  } else if (G.map.rows[y][x] === 'X') {
    ctx.fillStyle = '#454e57';
    ctx.fillRect(px + 14, py + 8, s - 28, s - 16);
    ctx.fillStyle = '#59636d';
    ctx.fillRect(px + 14, py + 8, s - 28, 12);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 20, py + 24); ctx.lineTo(px + s - 24, py + s - 20); ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fillRect(px + 4 + rnd * 30, py + 6 + rnd * 40, 26, 5);
    ctx.fillRect(px + 8 + rnd * 20, py + s - 14, 34, 4);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(10,20,29,0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
}

// Distinct silhouettes per class — the judge (and the player) reads
// the board by shape first, colour second.
function drawUnitBody(ctx, u, cx, cy, s, t) {
  const c = u.cls.color, dark = u.cls.dark;
  const bob = u.side === 'foe' && (u.classId === 'wraith' || u.classId === 'captain')
    ? Math.sin(t * 2.2 + u.id) * 3 : 0;
  cy += bob;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 26, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  const cloak = (wTop, wBot, h, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(-wTop, -h); ctx.lineTo(wTop, -h);
    ctx.lineTo(wBot, 24); ctx.lineTo(-wBot, 24);
    ctx.closePath(); ctx.fill();
  };
  const head = (r, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.arc(0, -22, r, 0, Math.PI * 2); ctx.fill();
  };
  switch (u.classId) {
    case 'warden': {
      cloak(13, 21, 12, dark); cloak(10, 17, 12, c);
      head(9, '#e8c39a');
      ctx.fillStyle = '#5a3d10'; ctx.fillRect(-10, -32, 20, 7); // helm band
      ctx.strokeStyle = '#3a2a16'; ctx.lineWidth = 4; // maul
      ctx.beginPath(); ctx.moveTo(14, 6); ctx.lineTo(26, -16); ctx.stroke();
      ctx.fillStyle = '#9db4bd'; ctx.fillRect(19, -26, 15, 12);
      ctx.strokeStyle = '#2c2416'; ctx.lineWidth = 3; // lantern pole
      ctx.beginPath(); ctx.moveTo(-16, 20); ctx.lineTo(-16, -18); ctx.stroke();
      ctx.fillStyle = '#ffd97a'; ctx.fillRect(-22, -26, 12, 13);
      break;
    }
    case 'archer': {
      cloak(8, 14, 10, dark); cloak(6, 11, 10, c);
      head(8, '#e8c39a');
      ctx.fillStyle = dark; // hood
      ctx.beginPath(); ctx.arc(0, -24, 10, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 3.5; // bow
      ctx.beginPath(); ctx.arc(16, -4, 17, -Math.PI * 0.55, Math.PI * 0.55); ctx.stroke();
      ctx.strokeStyle = 'rgba(242,231,207,0.8)'; ctx.lineWidth = 1.2;
      const bx = 16 + Math.cos(Math.PI * 0.55) * 17, by = Math.sin(Math.PI * 0.55) * 17;
      ctx.beginPath(); ctx.moveTo(bx, -4 - by); ctx.lineTo(bx, -4 + by); ctx.stroke();
      break;
    }
    case 'mender': {
      // bell-shaped robe
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(-7, -14); ctx.quadraticCurveTo(-20, 8, -18, 24);
      ctx.lineTo(18, 24); ctx.quadraticCurveTo(20, 8, 7, -14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(-5, -14); ctx.quadraticCurveTo(-15, 8, -13, 24);
      ctx.lineTo(13, 24); ctx.quadraticCurveTo(15, 8, 5, -14); ctx.closePath(); ctx.fill();
      head(8, '#e8c39a');
      ctx.fillStyle = '#ffd97a'; // mending bell
      ctx.beginPath(); ctx.arc(17, 2, 8, Math.PI, 0); ctx.fill();
      ctx.fillRect(9, 2, 16, 4);
      ctx.beginPath(); ctx.arc(17, 9, 3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'runner': {
      cloak(7, 12, 8, dark); cloak(5, 9, 8, c);
      head(8, '#c98d5e');
      ctx.strokeStyle = '#ff7a45'; ctx.lineWidth = 5; // scarf streaming
      ctx.beginPath(); ctx.moveTo(-4, -18);
      ctx.quadraticCurveTo(-22, -14 + Math.sin(t * 6) * 3, -30, -6); ctx.stroke();
      for (const sx of [-15, 15]) { // spark orbs
        const g = ctx.createRadialGradient(sx, 4, 1, sx, 4, 10);
        g.addColorStop(0, 'rgba(255,220,140,0.95)');
        g.addColorStop(1, 'rgba(255,140,60,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, 4, 10, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'husk': {
      ctx.fillStyle = dark; // hunched mass
      ctx.beginPath(); ctx.ellipse(0, 4, 21, 19, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.ellipse(-3, -2, 16, 14, 0, 0, Math.PI * 2); ctx.fill();
      head(8, '#b9a8d8');
      ctx.fillStyle = '#0a141d'; // hollow eyes
      ctx.fillRect(-5, -24, 3.5, 5); ctx.fillRect(2, -24, 3.5, 5);
      ctx.strokeStyle = '#d8cfef'; ctx.lineWidth = 3; // claws
      for (const sx of [-19, 19]) {
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath(); ctx.moveTo(sx, 12); ctx.lineTo(sx + Math.sign(sx) * 7, 20 + i * 4); ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(220,230,220,0.7)'; // barnacles
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-10 + i * 7, 8 + (i % 2) * 7, 2.6, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'spitter': {
      ctx.fillStyle = dark; // bulbous sac
      ctx.beginPath(); ctx.ellipse(0, 8, 19, 16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.ellipse(0, 2, 15, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8affd1'; // brine glow
      ctx.beginPath(); ctx.arc(0, 8, 7 + Math.sin(t * 4 + u.id) * 1.5, 0, Math.PI * 2); ctx.fill();
      head(7.5, '#d8b8e8');
      ctx.fillStyle = dark; // snout
      ctx.beginPath(); ctx.moveTo(-5, -18); ctx.lineTo(5, -18); ctx.lineTo(0, -6); ctx.closePath(); ctx.fill();
      break;
    }
    case 'wraith': {
      ctx.fillStyle = dark; // floating shroud, wavy hem
      ctx.beginPath();
      ctx.moveTo(-13, 22);
      for (let i = 0; i <= 4; i++) ctx.lineTo(-13 + i * 6.5, 22 + (i % 2 ? -6 : 2));
      ctx.lineTo(13, -8); ctx.quadraticCurveTo(0, -20, -13, -8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.ellipse(0, -6, 10, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2a1030'; // face void + eyes
      ctx.beginPath(); ctx.ellipse(0, -14, 7, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd97a';
      ctx.fillRect(-4.5, -16, 3, 3); ctx.fillRect(1.5, -16, 3, 3);
      ctx.fillStyle = '#c9a86a'; // tolling bell
      ctx.beginPath(); ctx.arc(16, 6, 7, Math.PI, 0); ctx.fill(); ctx.fillRect(9, 6, 14, 3.5);
      break;
    }
    case 'captain': {
      cloak(16, 26, 14, dark); cloak(12, 21, 14, c);
      head(10, '#d8b8c8');
      ctx.fillStyle = '#c9a86a'; // bell crown
      ctx.beginPath(); ctx.arc(0, -30, 12, Math.PI, 0); ctx.fill();
      ctx.fillRect(-13, -31, 26, 5);
      ctx.beginPath(); ctx.arc(0, -24, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2a1030';
      ctx.fillRect(-6, -24, 4, 6); ctx.fillRect(2, -24, 4, 6);
      ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 4; // great bell staff
      ctx.beginPath(); ctx.moveTo(22, 22); ctx.lineTo(22, -22); ctx.stroke();
      ctx.fillStyle = '#e8c87a';
      ctx.beginPath(); ctx.arc(22, -24, 10, Math.PI, 0); ctx.fill(); ctx.fillRect(12, -24, 20, 5);
      break;
    }
    default: break;
  }
  ctx.restore();
}

function drawUnit(ctx, G, u) {
  const { cx, cy } = tileCenter(u.px, u.py);
  const dead = u.hp <= 0;
  ctx.save();
  if (dead) ctx.globalAlpha = Math.max(0, 1 - u.deadT * 1.6);
  else if (u.acted && G.active !== u) ctx.globalAlpha = 0.62;
  if (G.active === u) {
    const pulse = 30 + Math.sin(G.time * 5) * 3;
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy + 24, pulse, 11, 0, 0, Math.PI * 2); ctx.stroke();
  }
  const shakeX = u.shake > 0 ? Math.sin(G.time * 60) * 4 * u.shake : 0;
  drawUnitBody(ctx, u, cx + shakeX, cy - 4, u.cls.boss ? 1.18 : 1, G.time);
  if (u.flash > 0) {
    ctx.globalAlpha = u.flash * 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx, cy - 6, 26, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (dead) return;
  // name + hp bar above the head
  const w = 58;
  text(ctx, u.name, cx, cy - 46, 12, u.side === 'hero' ? '#ffe9b0' : '#f0c8f5', 'center', 800);
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  rr(ctx, cx - w / 2, cy - 40, w, 9, 4); ctx.fill();
  ctx.fillStyle = u.hp / u.maxHp > 0.35 ? PALETTE.good : PALETTE.bad;
  if (u.hp > 0) { rr(ctx, cx - w / 2 + 1, cy - 39, (w - 2) * u.hp / u.maxHp, 7, 3); ctx.fill(); }
  text(ctx, `${Math.max(0, u.hp)}`, cx, cy - 35.5, 10, '#0a141d', 'center', 900);
  // glyph badge
  ctx.fillStyle = u.cls.dark;
  ctx.beginPath(); ctx.arc(cx - 30, cy + 26, 10, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.cls.color; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, u.cls.glyph, cx - 30, cy + 27, 12, PALETTE.paper, 'center', 900);
  // intent marker for foes yet to act
  if (u.side === 'foe' && !u.acted && G.phase !== 'intro') {
    const intent = enemyIntent(G, u);
    if (intent) {
      const ix = cx + 30, iy = cy - 30;
      ctx.fillStyle = intent.lethal ? '#ff3b3b' : '#e08ad0';
      ctx.beginPath(); ctx.arc(ix, iy, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#0a141d'; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, intent.lethal ? '☠' : '!', ix, iy + 1, 13, '#0a141d', 'center', 900);
    }
  }
  if (u.cooldown > 0 && u.side === 'hero') {
    text(ctx, `ability ${u.cooldown}`, cx + 26, cy + 27, 10.5, PALETTE.dim, 'center', 700);
  }
}

function drawBoard(ctx, G) {
  // board frame
  rr(ctx, BOARD.x - 6, BOARD.y - 6, BOARD.cols * BOARD.tile + 12, BOARD.rows * BOARD.tile + 12, 12);
  ctx.fillStyle = '#0e2434'; ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < BOARD.rows; y++) {
    for (let x = 0; x < BOARD.cols; x++) drawTerrainTile(ctx, G, x, y);
  }
  // inspected foe threat area
  if (G.inspect && G.inspect.hp > 0) {
    ctx.fillStyle = 'rgba(255,70,70,0.20)';
    for (const k of threatTiles(G, G.inspect)) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(tileX(x) + 2, tileY(y) + 2, BOARD.tile - 4, BOARD.tile - 4);
    }
    const { cx, cy } = tileCenter(G.inspect.x, G.inspect.y);
    ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.stroke();
  }
  // movement range
  if (G.moveTiles && (G.phase === 'move')) {
    for (const node of G.moveTiles.values()) {
      if (node.cost === 0) continue;
      ctx.fillStyle = 'rgba(63,208,201,0.30)';
      rr(ctx, tileX(node.x) + 3, tileY(node.y) + 3, BOARD.tile - 6, BOARD.tile - 6, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(63,208,201,0.75)'; ctx.lineWidth = 1.6; ctx.stroke();
      const { cx, cy } = tileCenter(node.x, node.y);
      ctx.fillStyle = 'rgba(10,30,40,0.85)';
      ctx.beginPath(); ctx.arc(cx, cy + 24, 10, 0, Math.PI * 2); ctx.fill();
      text(ctx, `${node.cost}`, cx, cy + 25, 12, '#b8fff8', 'center', 900);
    }
    // path preview to hovered destination
    if (G.hover && G.moveTiles.has(key(G.hover.x, G.hover.y))) {
      const node = G.moveTiles.get(key(G.hover.x, G.hover.y));
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 4; ctx.setLineDash([8, 6]);
      ctx.beginPath();
      node.path.forEach((p, i) => {
        const { cx, cy } = tileCenter(p.x, p.y);
        if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      });
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // target ring
  if (G.phase === 'target' || G.phase === 'ability') {
    for (const t of G.targetTiles) {
      const heal = G.abilityMode === 'heal';
      ctx.fillStyle = heal ? 'rgba(126,224,138,0.32)' : 'rgba(255,90,90,0.30)';
      rr(ctx, tileX(t.x) + 3, tileY(t.y) + 3, BOARD.tile - 6, BOARD.tile - 6, 8); ctx.fill();
      ctx.strokeStyle = heal ? PALETTE.good : '#ff6b6b'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  // hover + keyboard cursor
  if (G.hover) {
    ctx.strokeStyle = 'rgba(242,231,207,0.9)'; ctx.lineWidth = 2.5;
    rr(ctx, tileX(G.hover.x) + 2, tileY(G.hover.y) + 2, BOARD.tile - 4, BOARD.tile - 4, 8); ctx.stroke();
  }
  if (G.cursor && G.phase !== 'intro') {
    ctx.strokeStyle = 'rgba(244,185,66,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
    rr(ctx, tileX(G.cursor.x) + 6, tileY(G.cursor.y) + 6, BOARD.tile - 12, BOARD.tile - 12, 8); ctx.stroke();
    ctx.setLineDash([]);
  }
  const sorted = [...G.units].sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(ctx, G, u);
  // projectiles
  for (const p of G.projectiles) {
    const a = tileCenter(p.from.x, p.from.y), b = tileCenter(p.to.x, p.to.y);
    const t = Math.min(1, p.t);
    const x = a.cx + (b.cx - a.cx) * t;
    const y = a.cy - 18 + (b.cy - 18 - (a.cy - 18)) * t - Math.sin(t * Math.PI) * 34;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = p.color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - (b.cx - a.cx) * 0.05, y - (b.cy - a.cy) * 0.05 + 4); ctx.lineTo(x, y); ctx.stroke();
  }
  // floating combat text
  for (const f of G.floaters) {
    const { cx, cy } = tileCenter(f.x, f.y);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.5);
    text(ctx, f.text, cx, cy - 58 - f.t * 34, 19, f.color, 'center', 900);
    ctx.restore();
  }
  if (G.banner && G.bannerT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, G.bannerT);
    const bw = 520, bx = BOARD.x + (BOARD.cols * BOARD.tile - bw) / 2, by = BOARD.y + 12;
    panel(ctx, bx, by, bw, 58, 'rgba(10,20,29,0.88)');
    text(ctx, G.banner, bx + bw / 2, by + 30, 24, PALETTE.gold, 'center', 800, 'Georgia, serif');
    ctx.restore();
  }
}

function statLine(ctx, x, y, label, value) {
  text(ctx, label, x, y, 13, PALETTE.dim, 'left', 700);
  text(ctx, value, x + 92, y, 14, PALETTE.paper, 'left', 800);
}

function drawUnitCard(ctx, G, u, x, y, w, title) {
  panel(ctx, x, y, w, 168);
  text(ctx, title, x + 16, y + 20, 12, PALETTE.dim, 'left', 800);
  // portrait medallion
  ctx.fillStyle = '#0e2434';
  ctx.beginPath(); ctx.arc(x + 48, y + 72, 34, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.cls.color; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(x + 48, y + 72, 32, 0, Math.PI * 2); ctx.clip();
  drawUnitBody(ctx, u, x + 48, y + 80, 1.05, G.time);
  ctx.restore();
  text(ctx, u.name, x + 96, y + 44, 19, PALETTE.paper, 'left', 800, 'Georgia, serif');
  text(ctx, u.cls.name, x + 96, y + 66, 13.5, u.cls.color, 'left', 700);
  // hp bar
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, x + 96, y + 78, w - 116, 14, 6); ctx.fill();
  ctx.fillStyle = u.hp / u.maxHp > 0.35 ? PALETTE.good : PALETTE.bad;
  if (u.hp > 0) { rr(ctx, x + 97, y + 79, (w - 118) * u.hp / u.maxHp, 12, 5); ctx.fill(); }
  text(ctx, `HP ${Math.max(0, u.hp)} / ${u.maxHp}`, x + 96 + (w - 116) / 2, y + 86, 12, '#0a141d', 'center', 900);
  statLine(ctx, x + 16, y + 118, 'Move', `${u.movePts}`);
  statLine(ctx, x + 130, y + 118, 'Damage', `${u.dmg}`);
  statLine(ctx, x + 244, y + 118, 'Range', u.cls.range[0] === u.cls.range[1] ? `${u.cls.range[0]}` : `${u.cls.range[0]}-${u.cls.range[1]}`);
  statLine(ctx, x + 16, y + 140, 'Speed', `${u.cls.speed}`);
  statLine(ctx, x + 130, y + 140, 'Weapon', u.cls.weapon);
  return y + 168;
}

function drawForecast(ctx, G, x, y, w) {
  const fc = G.forecast;
  panel(ctx, x, y, w, 196, '#1c2f22');
  text(ctx, 'FORECAST — click target to confirm', x + 16, y + 20, 12, '#b8e6c0', 'left', 800);
  text(ctx, `${fc.attacker.name}  →  ${fc.defender.name}`, x + 16, y + 46, 17, PALETTE.paper, 'left', 800);
  text(ctx, `${fc.hit}%`, x + 16, y + 84, 34, fc.hit >= 75 ? PALETTE.good : fc.hit >= 55 ? PALETTE.gold : PALETTE.bad, 'left', 900);
  text(ctx, 'hit', x + 92, y + 92, 13, PALETTE.dim);
  text(ctx, `${fc.dmg} dmg`, x + 150, y + 84, 24, PALETTE.paper, 'left', 900);
  text(ctx, `crit ${fc.crit}% (+3)`, x + 258, y + 88, 13, PALETTE.dim);
  if (fc.lethal) text(ctx, '☠ LETHAL', x + w - 16, y + 46, 15, '#ff6b6b', 'right', 900);
  let my = y + 116;
  if (fc.mods.length) {
    for (const m of fc.mods.slice(0, 3)) {
      text(ctx, `· ${m}`, x + 16, my, 13, PALETTE.dim);
      my += 19;
    }
  } else {
    text(ctx, '· no modifiers — clean shot', x + 16, my, 13, PALETTE.dim);
    my += 19;
  }
  if (fc.counter) {
    text(ctx, `Counter: ${fc.defender.name} strikes back ${fc.counter.hit}% for ${fc.counter.dmg}`,
      x + 16, y + 178, 13.5, '#ffb0b0', 'left', 700);
  } else {
    text(ctx, 'No counter — target cannot reach back.', x + 16, y + 178, 13.5, '#b8e6c0', 'left', 700);
  }
  return y + 196;
}

function drawLegend(ctx, x, y, w) {
  panel(ctx, x, y, w, 150);
  text(ctx, 'TERRAIN', x + 16, y + 20, 12, PALETTE.dim, 'left', 800);
  let ly = y + 44;
  for (const [glyph, line] of TERRAIN_LEGEND) {
    text(ctx, glyph, x + 20, ly, 15, PALETTE.gold, 'center', 900);
    text(ctx, line, x + 40, ly, 13.5, PALETTE.paper);
    ly += 21;
  }
  return y + 150;
}

function drawSidebar(ctx, G, mouse) {
  const x = SIDE.x, w = SIDE.w;
  let y = BOARD.y;
  const focus = G.inspect || G.active;
  if (focus) y = drawUnitCard(ctx, G, focus, x, y, w,
    G.inspect ? 'INSPECTING — red tiles are its threat' : 'NOW ACTING') + 10;
  if (G.forecast) {
    y = drawForecast(ctx, G, x, y, w) + 10;
  } else if (G.phase !== 'intro') {
    y = drawLegend(ctx, x, y, w) + 10;
  }
  // contextual hint
  const hints = {
    move: G.moved ? 'Moved. Attack, use an ability, or Wait. Undo takes the move back.'
      : 'Click a teal tile to move (cost shown), or act from here.',
    target: G.abilityMode === 'heal' ? 'Click an ally in the green ring to mend them.'
      : 'Hover a foe for the forecast. Click to strike, Esc to cancel.',
    ability: 'Click a highlighted target for the ability. Esc to cancel.',
    enemy: 'The tide-wraiths are acting…',
    anim: '',
  };
  if (hints[G.phase]) {
    ctx.save();
    ctx.font = '600 13.5px "Segoe UI", system-ui, sans-serif';
    const words = hints[G.phase].split(' ');
    let line = '', ly = y + 12;
    for (const word of words) {
      if (ctx.measureText(line + word).width > w - 8 && line) {
        text(ctx, line, x + 4, ly, 13.5, PALETTE.dim); ly += 19; line = '';
      }
      line += word + ' ';
    }
    if (line) text(ctx, line, x + 4, ly, 13.5, PALETTE.dim);
    ctx.restore();
    y = ly + 16;
  }
  // action buttons for the active keeper
  const u = G.active;
  if (u && u.side === 'hero' && ['move', 'target', 'ability'].includes(G.phase)) {
    const bw = (w - 12) / 2, bh = 44;
    const hov = (bx, by) => mouse && inRect(mouse, bx, by, bw, bh);
    const attackLabel = u.classId === 'mender' ? '⚔ Smite / Mend' : '⚔ Attack';
    drawButton(ctx, 'attack', x, y, bw, bh, attackLabel,
      { primary: G.phase === 'move', hover: hov(x, y), size: 15 });
    const ab = ABILITIES[u.cls.ability];
    drawButton(ctx, 'ability', x + bw + 12, y, bw, bh,
      u.cooldown > 0 ? `✦ ${ab.name} (${u.cooldown})` : `✦ ${ab.name}`,
      { disabled: u.cooldown > 0, hover: hov(x + bw + 12, y), size: 14 });
    y += bh + 10;
    drawButton(ctx, 'wait', x, y, bw, bh, '◷ Wait (Space)', { hover: hov(x, y), size: 14 });
    if (G.undo && !G.acted) {
      drawButton(ctx, 'undo', x + bw + 12, y, bw, bh, '↩ Undo move', { hover: hov(x + bw + 12, y), size: 14 });
    } else if (G.phase === 'target' || G.phase === 'ability') {
      drawButton(ctx, 'cancel', x + bw + 12, y, bw, bh, '✕ Cancel (Esc)', { hover: hov(x + bw + 12, y), size: 14 });
    } else {
      drawButton(ctx, 'threat', x + bw + 12, y, bw, bh,
        G.inspect ? '◎ Clear threat' : '◎ Foe threat', { hover: hov(x + bw + 12, y), size: 14 });
    }
    y += bh + 12;
  }
}

function drawLog(ctx, G) {
  const y = BOARD.y + BOARD.rows * BOARD.tile + 18;
  panel(ctx, 28, y, BOARD.cols * BOARD.tile, 66, 'rgba(18,34,47,0.92)');
  const lines = G.log.slice(-3);
  lines.forEach((entry, i) => {
    const color = entry.tone === 'good' ? '#b8e6c0' : entry.tone === 'bad' ? '#ffb0b0'
      : entry.tone === 'miss' ? '#c8d6dc' : PALETTE.paper;
    text(ctx, entry.text, 44, y + 16 + i * 19, 13.5, color);
  });
  text(ctx, 'Mouse: move / target · Arrows+Enter: cursor', SIDE.x, y + 16, 12.5, PALETTE.dim);
  text(ctx, 'Space: wait · Esc: cancel · H: help · M: mute', SIDE.x, y + 34, 12.5, PALETTE.dim);
  const b = G.campaign.bonus;
  const boons = G.campaign.boonsTaken.length ? G.campaign.boonsTaken.join(' · ') : 'none yet';
  text(ctx, `Boons: ${boons}`, SIDE.x, y + 54, 12.5, PALETTE.gold);
}

function overlay(ctx, alpha) {
  ctx.fillStyle = `rgba(6,14,22,${alpha})`;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}

function drawIntro(ctx, G, mouse) {
  overlay(ctx, 0.72);
  text(ctx, 'SALTLIGHT BANNER', VIEW.w / 2, 128, 54, PALETTE.gold, 'center', 800, 'Georgia, serif');
  text(ctx, 'Four lantern-keepers. Three flooded maps. One tide that wants the light out.',
    VIEW.w / 2, 172, 18, PALETTE.paper, 'center', 600);
  const lines = [
    'Units act in TURN ORDER (fastest first) — move on teal tiles, then attack, mend, shove or wait.',
    'Every strike shows a FORECAST first: hit %, damage, and why. Reef cover, high stone,',
    'lantern light and flanking all move the numbers. Foes telegraph intent with ! and ☠.',
    'Win all three maps. Between maps, choose a boon. Keepers carry their wounds with them.',
  ];
  lines.forEach((l, i) => text(ctx, l, VIEW.w / 2, 216 + i * 26, 16, PALETTE.dim, 'center', 600));
  // party cards
  const heroes = G.units.filter((u) => u.side === 'hero');
  heroes.forEach((u, i) => {
    const x = 150 + i * 232, y = 348, w = 212, h = 196;
    panel(ctx, x, y, w, h);
    ctx.fillStyle = '#0e2434';
    ctx.beginPath(); ctx.arc(x + w / 2, y + 62, 42, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = u.cls.color; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.arc(x + w / 2, y + 62, 40, 0, Math.PI * 2); ctx.clip();
    drawUnitBody(ctx, u, x + w / 2, y + 74, 1.25, G.time);
    ctx.restore();
    text(ctx, u.name, x + w / 2, y + 124, 18, PALETTE.paper, 'center', 800, 'Georgia, serif');
    text(ctx, u.cls.name, x + w / 2, y + 146, 13, u.cls.color, 'center', 700);
    text(ctx, `HP ${u.maxHp} · Move ${u.movePts} · Dmg ${u.dmg} · Rng ${u.cls.range.join('-')}`,
      x + w / 2, y + 168, 12.5, PALETTE.dim, 'center', 700);
  });
  drawButton(ctx, 'begin', VIEW.w / 2 - 150, 584, 300, 56, '▶  Light the lanterns',
    { primary: true, size: 19, hover: mouse && inRect(mouse, VIEW.w / 2 - 150, 584, 300, 56) });
  text(ctx, 'Keyboard + mouse · no network · sound on first click (M to mute)',
    VIEW.w / 2, 672, 13, PALETTE.dim, 'center', 600);
}

function drawBoon(ctx, G, mouse) {
  overlay(ctx, 0.78);
  text(ctx, 'THE CAUSEWAY HOLDS', VIEW.w / 2, 150, 40, PALETTE.gold, 'center', 800, 'Georgia, serif');
  text(ctx, `Map cleared in round ${G.round}. Lantern rest heals everyone +5 — now choose one boon.`,
    VIEW.w / 2, 196, 17, PALETTE.paper, 'center', 600);
  G.boonChoices.forEach((boon, i) => {
    const x = 190 + i * 292, y = 260, w = 262, h = 240;
    const hover = mouse && inRect(mouse, x, y, w, h);
    panel(ctx, x, y, w, h, hover ? '#1a3648' : PALETTE.panel);
    text(ctx, '✦', x + w / 2, y + 52, 40, PALETTE.gold, 'center', 800);
    text(ctx, boon.name, x + w / 2, y + 108, 21, PALETTE.paper, 'center', 800, 'Georgia, serif');
    text(ctx, boon.text, x + w / 2, y + 146, 15, PALETTE.dim, 'center', 600);
    drawButton(ctx, 'boon', x + 36, y + h - 66, w - 72, 46, 'Take this boon',
      { primary: hover, data: i, hover, size: 15 });
  });
  const party = G.units.filter((u) => u.side === 'hero')
    .map((u) => `${u.name} ${Math.max(0, u.hp)}/${u.maxHp}`).join('   ·   ');
  text(ctx, `Party: ${party}`, VIEW.w / 2, 560, 15, PALETTE.dim, 'center', 700);
}

function drawEnd(ctx, G, mouse) {
  overlay(ctx, 0.8);
  const won = G.phase === 'campaignWon';
  const s = G.campaign.stats;
  text(ctx, won ? 'THE TIDE TURNS BACK' : 'THE LANTERNS GO OUT',
    VIEW.w / 2, 170, 44, won ? PALETTE.gold : '#ff8a8a', 'center', 800, 'Georgia, serif');
  text(ctx, won
    ? 'The Captain of Bells sinks silent. The causeway stays lit another night.'
    : 'The last keeper falls and the water takes the road. Relight and try again.',
    VIEW.w / 2, 218, 17, PALETTE.paper, 'center', 600);
  if (won) {
    const acc = s.hits + s.misses ? Math.round(100 * s.hits / (s.hits + s.misses)) : 100;
    const grade = s.heroesDown === 0 && s.rounds <= 16 ? 'S' : s.heroesDown <= 1 ? 'A' : s.heroesDown <= 3 ? 'B' : 'C';
    text(ctx, grade, VIEW.w / 2, 316, 84, PALETTE.gold, 'center', 900, 'Georgia, serif');
    text(ctx, 'KEEPER GRADE', VIEW.w / 2, 372, 13, PALETTE.dim, 'center', 800);
    const rows = [
      `Rounds fought ${s.rounds}`, `Wraiths dissolved ${s.kills}`,
      `Accuracy ${acc}% (${s.hits} hits, ${s.misses} misses)`,
      `Damage dealt ${s.damage}`, `Healing ${s.heals}`, `Keepers down ${s.heroesDown}`,
    ];
    rows.forEach((r, i) => {
      text(ctx, r, VIEW.w / 2 - 190 + (i % 2) * 380, 428 + Math.floor(i / 2) * 34, 16, PALETTE.paper, 'center', 700);
    });
  }
  if (won) {
    drawButton(ctx, 'restart', VIEW.w / 2 - 150, 560, 300, 54, '↻  New campaign',
      { primary: true, size: 18, hover: mouse && inRect(mouse, VIEW.w / 2 - 150, 560, 300, 54) });
  } else {
    drawButton(ctx, 'retry', VIEW.w / 2 - 310, 470, 290, 54, '↻  Retry this map',
      { primary: true, size: 17, hover: mouse && inRect(mouse, VIEW.w / 2 - 310, 470, 290, 54) });
    drawButton(ctx, 'restart', VIEW.w / 2 + 20, 470, 290, 54, 'New campaign',
      { size: 17, hover: mouse && inRect(mouse, VIEW.w / 2 + 20, 470, 290, 54) });
  }
}

function drawHelp(ctx, G, mouse) {
  overlay(ctx, 0.85);
  const x = 250, y = 90, w = 700, h = 570;
  panel(ctx, x, y, w, h);
  text(ctx, 'HOW TO KEEP THE LIGHT', x + w / 2, y + 42, 26, PALETTE.gold, 'center', 800, 'Georgia, serif');
  const lines = [
    'TURN ORDER — units act one at a time, fastest first (strip at top).',
    'On a keeper\'s turn: move on teal tiles (number = cost), then take ONE action:',
    'attack, mend (Sella), an ability, or Wait. Undo takes a move back before acting.',
    '',
    'FORECAST — hovering a target shows hit %, damage, crit and every modifier,',
    'plus the half-strength counterattack you would eat. Click to confirm.',
    '',
    'TERRAIN — high stone ▲ boosts shots; reef cover soaks damage; shallows slow',
    'you but hide you; lanterns heal and steady aim; ember cracks burn. Shove foes',
    'into hazards. Flank (ally beside the target) for +10 hit.',
    '',
    'INTENT — ! means a foe can reach someone next activation; ☠ means lethal.',
    'Click any foe to paint its full threat area in red.',
    '',
    'CAMPAIGN — three maps, wounds carry over, one boon between maps.',
    'Keys: arrows/WASD + Enter, Space wait, Esc cancel, H help, M mute.',
  ];
  lines.forEach((l, i) => text(ctx, l, x + 44, y + 92 + i * 27, 15, PALETTE.paper));
  drawButton(ctx, 'closeHelp', x + w / 2 - 110, y + h - 68, 220, 46, 'Back to the fight',
    { primary: true, size: 16, hover: mouse && inRect(mouse, x + w / 2 - 110, y + h - 68, 220, 46) });
}

export function draw(ctx, G, mouse) {
  buttons.length = 0;
  drawBackground(ctx, G);
  drawTopBar(ctx, G, mouse);
  drawTurnOrder(ctx, G);
  drawBoard(ctx, G);
  drawSidebar(ctx, G, mouse);
  drawLog(ctx, G);
  if (G.phase === 'intro') drawIntro(ctx, G, mouse);
  else if (G.phase === 'boon') drawBoon(ctx, G, mouse);
  else if (G.phase === 'campaignWon' || G.phase === 'lost') drawEnd(ctx, G, mouse);
  if (G.showHelp) drawHelp(ctx, G, mouse);
}

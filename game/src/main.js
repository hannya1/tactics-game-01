// Saltlight Banner — game orchestration: activation flow, player
// actions (move / attack / mend / abilities / wait / undo), enemy
// turns, animation queue, campaign progression and screenshot staging.

import { ABILITIES, BOONS, BOARD, VIEW } from './config.js';
import { dist, key, movementRange, rangeTiles, unitAt } from './pathfinding.js';
import {
  alive, battleOutcome, beginRound, currentUnit, newCampaign, pushLog, saveHeroHp, startMap,
} from './state.js';
import { canCounter, forecastAttack, inRange, resolveHeal, resolveShove, resolveStrike } from './combat.js';
import { planEnemyTurn } from './ai.js';
import { buttons, draw } from './render.js';
import { attachInput } from './input.js';
import { playSound, startPad, stopPad } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261213;

let campaign = newCampaign(seed);
let G = startMap(campaign);
let mouse = null;
let queue = []; // {delay, fn} steps, run when no movement animation plays
let moveAnim = null;

function say(text) {
  const el = document.getElementById('status');
  if (el) el.textContent = text;
}

function after(delay, fn) { queue.push({ delay, fn }); }
function sound(name) { playSound(name, G.muted); }

function banner(text) { G.banner = text; G.bannerT = 2.2; }

function animateMove(unit, path, done) {
  if (!path || path.length < 2) { unit.px = unit.x; unit.py = unit.y; done && done(); return; }
  moveAnim = { unit, path, seg: 0, t: 0, done };
  sound('move');
}

function refreshMoveTiles() {
  G.moveTiles = movementRange(G, G.active, G.active.movePts);
}

function startActivation() {
  G.forecast = null;
  G.targetTiles = [];
  G.abilityMode = null;
  let unit = currentUnit(G);
  if (!unit) {
    beginRound(G);
    banner(`Round ${G.round}`);
    sound('bell');
    unit = currentUnit(G);
  }
  G.active = unit;
  G.moved = false;
  G.undo = null;
  G.cursor = { x: unit.x, y: unit.y };
  if (unit.side === 'hero') {
    G.phase = 'move';
    refreshMoveTiles();
    pushLog(G, `${unit.name} (${unit.cls.name}) to act.`);
    say(`${unit.name} to act. Click a teal tile to move, or choose an action.`);
    sound('turn');
  } else {
    G.phase = 'enemy';
    G.moveTiles = null;
    after(0.55, () => runEnemy(unit));
  }
}

function endActivation() {
  if (G.active) G.active.acted = true;
  G.turnIdx++;
  G.forecast = null;
  G.targetTiles = [];
  G.abilityMode = null;
  const outcome = battleOutcome(G);
  if (outcome === 'lost') {
    G.phase = 'lost';
    sound('die');
    return;
  }
  if (outcome === 'won') {
    saveHeroHp(G);
    if (campaign.mapIndex >= 2) {
      G.phase = 'campaignWon';
      sound('fanfare');
    } else {
      const pool = [...BOONS];
      G.boonChoices = [];
      for (let i = 0; i < 3; i++) {
        G.boonChoices.push(pool.splice(Math.floor(campaign.rng() * pool.length), 1)[0]);
      }
      G.phase = 'boon';
      sound('fanfare');
    }
    return;
  }
  startActivation();
}

function strikeWithCounter(attacker, defender, opts, done) {
  const ranged = dist(attacker, defender) > 1;
  sound(ranged ? 'shoot' : 'strike');
  if (ranged) {
    G.projectiles.push({
      from: { x: attacker.x, y: attacker.y }, to: { x: defender.x, y: defender.y },
      t: 0, color: attacker.side === 'hero' ? '#ffd97a' : '#e08ad0',
    });
  }
  after(ranged ? 0.38 : 0.16, () => {
    const report = resolveStrike(G, attacker, defender, opts);
    if (!report.hit) sound('miss');
    else if (report.killed) sound('die');
    else if (defender.side === 'hero') sound('hurt');
    after(0.55, () => {
      if (defender.hp > 0 && attacker.hp > 0 && canCounter(G, defender, attacker)) {
        pushLog(G, `${defender.name} counters!`);
        const back = resolveStrike(G, defender, attacker, { counter: true });
        if (!back.hit) sound('miss');
        after(0.55, done);
      } else done();
    });
  });
}

function runEnemy(foe) {
  if (foe.hp <= 0) { endActivation(); return; }
  const plan = planEnemyTurn(G, foe);
  foe.x = plan.dest.x; foe.y = plan.dest.y;
  animateMove(foe, plan.path, () => {
    if (plan.target && plan.target.hp > 0 && inRange(foe, plan.target)) {
      strikeWithCounter(foe, plan.target, {}, endActivation);
    } else {
      pushLog(G, `${foe.name} advances through the shallows.`);
      after(0.4, endActivation);
    }
  });
}

// ---- player actions -------------------------------------------------

function doMove(node) {
  const unit = G.active;
  if (!G.moved) G.undo = { x: unit.x, y: unit.y };
  unit.x = node.x; unit.y = node.y;
  G.moved = true;
  G.moveTiles = new Map();
  G.phase = 'anim';
  animateMove(unit, node.path, () => { G.phase = 'move'; });
}

function enterTargetMode(mode) {
  const unit = G.active;
  G.abilityMode = mode; // null | 'heal' | 'shove' | 'pierce'
  G.phase = mode === 'shove' || mode === 'pierce' ? 'ability' : 'target';
  let tiles;
  if (mode === 'shove') {
    tiles = alive(G, 'foe').filter((f) => dist(unit, f) === 1);
  } else if (mode === 'pierce') {
    tiles = alive(G, 'foe').filter((f) => inRange(unit, f, [2, 4]));
  } else {
    tiles = alive(G, 'foe').filter((f) => inRange(unit, f));
    if (unit.classId === 'mender') {
      tiles = tiles.concat(alive(G, 'hero').filter((h) => h.hp < h.maxHp && dist(unit, h) <= 2));
    }
  }
  G.targetTiles = tiles.map((u) => ({ x: u.x, y: u.y }));
  if (!tiles.length) {
    pushLog(G, mode === 'shove' ? 'No foe beside Bram to shove.'
      : 'No target in range — move closer or Wait.', 'miss');
    sound('miss');
    G.phase = 'move';
    G.abilityMode = null;
    if (!G.moved) refreshMoveTiles();
  }
}

function useAbility() {
  const unit = G.active;
  const ability = unit.cls.ability;
  if (unit.cooldown > 0) return;
  if (ability === 'bloom') {
    const healed = alive(G, 'hero').filter((h) => dist(unit, h) <= 2);
    for (const h of healed) resolveHeal(G, unit, h, 6);
    pushLog(G, `${unit.name}'s Lantern Bloom washes over the party.`, 'good');
    sound('heal');
    setCooldown(unit);
    after(0.6, endActivation);
  } else if (ability === 'dash') {
    setCooldown(unit);
    G.moved = false;
    G.undo = null;
    G.phase = 'move';
    refreshMoveTiles();
    pushLog(G, `${unit.name} dashes — move again, then act.`, 'good');
    sound('select');
  } else {
    enterTargetMode(ability);
  }
}

function setCooldown(unit) {
  const base = ABILITIES[unit.cls.ability].cooldown;
  unit.cooldown = Math.max(1, base - campaign.bonus.cooldownCut);
}

function confirmTarget(target) {
  const unit = G.active;
  const mode = G.abilityMode;
  G.phase = 'anim';
  G.forecast = null;
  G.targetTiles = [];
  if (target.side === 'hero') { // mender mend
    resolveHeal(G, unit, target, 7);
    sound('heal');
    after(0.6, endActivation);
  } else if (mode === 'shove') {
    setCooldown(unit);
    sound('strike');
    resolveShove(G, unit, target);
    target.px = target.x; target.py = target.y;
    after(0.65, endActivation);
  } else if (mode === 'pierce') {
    setCooldown(unit);
    strikeWithCounter(unit, target, { ignoreCover: true }, endActivation);
  } else {
    strikeWithCounter(unit, target, {}, endActivation);
  }
  G.abilityMode = null;
}

function clickTile(x, y) {
  if (G.showHelp) return;
  const clicked = unitAt(G, x, y);
  if (G.phase === 'move') {
    if (clicked && clicked.side === 'foe') {
      G.inspect = G.inspect === clicked ? null : clicked;
      sound('select');
      return;
    }
    if (clicked && clicked.side === 'hero' && clicked !== G.active) {
      G.inspect = clicked;
      sound('select');
      return;
    }
    G.inspect = null;
    if (!G.moved && G.moveTiles && G.moveTiles.has(key(x, y))) {
      const node = G.moveTiles.get(key(x, y));
      if (node.cost > 0) doMove(node);
    }
  } else if (G.phase === 'target' || G.phase === 'ability') {
    if (clicked && G.targetTiles.some((t) => t.x === x && t.y === y)) {
      confirmTarget(clicked);
    } else {
      cancelTarget();
    }
  }
}

function cancelTarget() {
  G.phase = 'move';
  G.abilityMode = null;
  G.forecast = null;
  G.targetTiles = [];
  if (!G.moved) refreshMoveTiles();
}

function pressButton(id, data) {
  startPad(G.muted);
  switch (id) {
    case 'begin':
      G.phase = 'move';
      banner(G.map.name.split('—')[1].trim());
      startActivation();
      break;
    case 'help': G.showHelp = true; break;
    case 'closeHelp': G.showHelp = false; break;
    case 'mute':
      G.muted = !G.muted;
      if (G.muted) stopPad(); else startPad(false);
      break;
    case 'attack': if (G.phase === 'move') enterTargetMode(null); break;
    case 'ability': if (G.phase === 'move') useAbility(); break;
    case 'wait':
      if (['move', 'target', 'ability'].includes(G.phase)) {
        pushLog(G, `${G.active.name} waits, lantern raised.`);
        endActivation();
      }
      break;
    case 'undo':
      if (G.undo && G.phase === 'move') {
        G.active.x = G.undo.x; G.active.y = G.undo.y;
        G.active.px = G.undo.x; G.active.py = G.undo.y;
        G.undo = null; G.moved = false;
        refreshMoveTiles();
        sound('select');
      }
      break;
    case 'cancel': cancelTarget(); break;
    case 'threat': {
      const foes = alive(G, 'foe');
      if (G.inspect) G.inspect = null;
      else if (foes.length) G.inspect = foes[0];
      sound('select');
      break;
    }
    case 'boon': {
      const boon = G.boonChoices[data];
      boon.apply(campaign.bonus);
      campaign.boonsTaken.push(boon.name);
      for (const classId of Object.keys(campaign.heroHp)) {
        if (campaign.heroHp[classId] > 0) campaign.heroHp[classId] += 5; // lantern rest
      }
      if (campaign.bonus.healAll) {
        for (const classId of Object.keys(campaign.heroHp)) {
          if (campaign.heroHp[classId] > 0) campaign.heroHp[classId] += campaign.bonus.healAll;
        }
        campaign.bonus.healAll = 0;
      }
      campaign.mapIndex++;
      const muted = G.muted;
      G = startMap(campaign);
      G.muted = muted;
      G.phase = 'intro';
      pushLog(G, `Boon taken: ${boon.name}.`);
      break;
    }
    case 'retry': {
      const muted = G.muted;
      G = startMap(campaign);
      G.muted = muted;
      G.phase = 'intro';
      break;
    }
    case 'restart': {
      const muted = G.muted;
      campaign = newCampaign(seed + Math.floor(Math.random() * 100000));
      G = startMap(campaign);
      G.muted = muted;
      break;
    }
    default: break;
  }
}

function hoverTile(x, y) {
  G.hover = { x, y };
  G.cursor = { x, y };
  const unit = unitAt(G, x, y);
  if ((G.phase === 'target' || G.phase === 'ability') && unit && unit.side === 'foe' &&
      G.targetTiles.some((t) => t.x === x && t.y === y)) {
    G.forecast = forecastAttack(G, G.active, unit, { ignoreCover: G.abilityMode === 'pierce' });
  } else if (G.phase === 'move' && unit && unit.side === 'foe' && G.active &&
             G.active.side === 'hero' && inRange(G.active, unit)) {
    G.forecast = forecastAttack(G, G.active, unit);
  } else if (G.phase !== 'target' && G.phase !== 'ability') {
    G.forecast = null;
  }
}

// ---- screenshot staging (deterministic, real game state) ------------

function place(G2, classId, x, y, hp) {
  const u = G2.units.find((v) => v.classId === classId && v.hp > 0) ||
    G2.units.find((v) => v.classId === classId);
  u.x = x; u.y = y; u.px = x; u.py = y;
  if (hp != null) u.hp = hp;
  return u;
}

function stageShot(name) {
  if (name === 'cover') {
    G.phase = 'move'; G.round = 3;
    place(G, 'warden', 5, 3, 18); place(G, 'archer', 3, 1, 15);
    place(G, 'mender', 3, 4, 13); place(G, 'runner', 6, 4, 12);
    const husks = G.units.filter((u) => u.classId === 'husk');
    husks[0].x = 6; husks[0].y = 3; husks[0].px = 6; husks[0].py = 3; husks[0].hp = 9;
    husks[1].x = 7; husks[1].y = 4; husks[1].px = 7; husks[1].py = 4; husks[1].hp = 13;
    place(G, 'spitter', 8, 2, 11); place(G, 'wraith', 6, 6, 8);
    G.order = [...G.units].sort((a, b) => b.cls.speed - a.cls.speed);
    G.active = G.units.find((u) => u.classId === 'warden');
    for (const u of G.units) u.acted = ['runner', 'wraith'].includes(u.classId);
    refreshMoveTiles();
    G.hover = { x: 6, y: 3 }; G.cursor = { x: 6, y: 3 };
    G.forecast = forecastAttack(G, G.active, husks[0]);
    G.log = [
      { text: 'Wren hits Reef Spitter for 5 from the high stone.', tone: 'good' },
      { text: 'Bell Wraith tolls at Pip (-4, drains 2).', tone: 'bad' },
      { text: 'Bram to act — husk flanked by Pip, lantern light near.', tone: '' },
    ];
  } else if (name === 'ability') {
    campaign.mapIndex = 1;
    G = startMap(campaign);
    G.phase = 'ability'; G.round = 4; G.abilityMode = 'pierce';
    place(G, 'archer', 2, 1, 12); place(G, 'warden', 3, 3, 16);
    place(G, 'mender', 2, 5, 14); place(G, 'runner', 5, 4, 15);
    const spitters = G.units.filter((u) => u.classId === 'spitter');
    spitters[0].x = 5; spitters[0].y = 1; spitters[0].px = 5; spitters[0].py = 1; spitters[0].hp = 11;
    spitters[1].x = 8; spitters[1].y = 4; spitters[1].px = 8; spitters[1].py = 4;
    const husks = G.units.filter((u) => u.classId === 'husk');
    husks[0].x = 6; husks[0].y = 3; husks[0].px = 6; husks[0].py = 3; husks[0].hp = 7;
    husks[1].x = 7; husks[1].y = 5; husks[1].px = 7; husks[1].py = 5;
    place(G, 'wraith', 6, 2, 10);
    G.order = [...G.units].sort((a, b) => b.cls.speed - a.cls.speed);
    G.active = G.units.find((u) => u.classId === 'archer');
    for (const u of G.units) u.acted = ['runner', 'wraith'].includes(u.classId);
    G.targetTiles = alive(G, 'foe').filter((f) => inRange(G.active, f, [2, 4]))
      .map((u) => ({ x: u.x, y: u.y }));
    G.hover = { x: 5, y: 1 }; G.cursor = { x: 5, y: 1 };
    G.forecast = forecastAttack(G, G.active, spitters[0], { ignoreCover: true });
    banner('Piercing Signal');
    G.log = [
      { text: 'Reef cover would blunt a normal shot — pierce ignores it.', tone: '' },
      { text: 'Bram holds the lantern tile; Sella mends Pip (+6).', tone: 'good' },
      { text: 'Wren lines up the Piercing Signal from high stone.', tone: '' },
    ];
  } else if (name === 'boon') {
    G.round = 6;
    for (const u of alive(G, 'foe')) { u.hp = 0; u.deadT = 2; }
    place(G, 'warden', 6, 3, 14); place(G, 'archer', 4, 2, 11);
    place(G, 'mender', 4, 4, 16); place(G, 'runner', 6, 5, 9);
    G.boonChoices = [BOONS[1], BOONS[3], BOONS[4]];
    G.phase = 'boon';
    G.active = null;
  } else if (name === 'victory') {
    campaign.mapIndex = 2;
    G = startMap(campaign);
    G.round = 7;
    for (const u of alive(G, 'foe')) { u.hp = 0; u.deadT = 2; }
    place(G, 'warden', 6, 3, 15); place(G, 'archer', 5, 2, 12);
    place(G, 'mender', 5, 4, 14); place(G, 'runner', 7, 4, 10);
    campaign.stats = { rounds: 15, hits: 31, misses: 6, damage: 168, heals: 34, kills: 15, heroesDown: 0 };
    campaign.boonsTaken = ['Bright Oil', 'Salt Ward'];
    G.phase = 'campaignWon';
    G.active = null;
  }
}

const shot = params.get('shot');
if (shot) stageShot(shot);

// ---- main loop --------------------------------------------------------

function update(dt) {
  G.time += dt;
  if (G.bannerT > 0) G.bannerT -= dt;
  for (const u of G.units) {
    if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 3);
    if (u.shake > 0) u.shake = Math.max(0, u.shake - dt * 2.5);
    if (u.hp <= 0 && u.deadT > 0) u.deadT += dt;
  }
  G.floaters = G.floaters.filter((f) => (f.t += dt) < 1.5);
  for (const p of G.projectiles) p.t += dt * 2.6;
  G.projectiles = G.projectiles.filter((p) => p.t < 1.05);
  if (moveAnim) {
    const a = moveAnim;
    a.t += dt * 5.2;
    while (a.t >= 1 && a.seg < a.path.length - 1) { a.t -= 1; a.seg++; }
    const from = a.path[a.seg];
    const to = a.path[Math.min(a.seg + 1, a.path.length - 1)];
    a.unit.px = from.x + (to.x - from.x) * Math.min(1, a.t);
    a.unit.py = from.y + (to.y - from.y) * Math.min(1, a.t);
    if (a.seg >= a.path.length - 1) {
      a.unit.px = a.unit.x; a.unit.py = a.unit.y;
      const done = a.done;
      moveAnim = null;
      done && done();
    }
  } else if (queue.length) {
    queue[0].delay -= dt;
    if (queue[0].delay <= 0) {
      const step = queue.shift();
      step.fn();
    }
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last || now)) / 1000);
  frame.last = now;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const scale = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#07121d';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  ctx.translate((window.innerWidth - VIEW.w * scale) / 2, (window.innerHeight - VIEW.h * scale) / 2);
  ctx.scale(scale, scale);
  update(dt);
  draw(ctx, G, mouse);
  requestAnimationFrame(frame);
}

attachInput(canvas, {
  getState: () => G,
  buttons: () => buttons,
  onButton: pressButton,
  onTile: clickTile,
  onHover: (pos, tile) => {
    mouse = pos;
    if (tile) hoverTile(tile.x, tile.y);
    else G.hover = null;
  },
  onKey: (action) => {
    if (action === 'wait') pressButton('wait');
    else if (action === 'cancel') { if (G.showHelp) G.showHelp = false; else cancelTarget(); }
    else if (action === 'help') G.showHelp = !G.showHelp;
    else if (action === 'mute') pressButton('mute');
    else if (action === 'confirm') {
      if (G.phase === 'intro') pressButton('begin');
      else if (G.cursor) clickTile(G.cursor.x, G.cursor.y);
    } else if (action.startsWith('cursor:')) {
      const [dx, dy] = action.slice(7).split(',').map(Number);
      const nx = Math.max(0, Math.min(BOARD.cols - 1, G.cursor.x + dx));
      const ny = Math.max(0, Math.min(BOARD.rows - 1, G.cursor.y + dy));
      hoverTile(nx, ny);
    }
  },
});

// Playtest / screenshot hooks (read-only state plus the same actions
// a player can take).
window.__saltlight = {
  state: () => G,
  campaign: () => campaign,
  clickTile, pressButton, hoverTile,
  tileCenter: (x, y) => ({
    x: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
    y: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
  }),
  buttons: () => buttons.map((b) => ({ ...b })),
};

requestAnimationFrame(frame);

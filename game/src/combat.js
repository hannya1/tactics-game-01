// Combat maths and resolution: the forecast a player reads before
// committing (hit chance with every modifier named, damage, counter),
// then the roll itself with a log line that explains a miss.

import { dist, terrainAt, unitAt, inBoard } from './pathfinding.js';
import { addFloater, pushLog } from './state.js';
import { rollPercent } from './random.js';

export function nearLantern(G, unit) {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = unit.x + dx, y = unit.y + dy;
      if (inBoard(x, y) && terrainAt(G, x, y).lantern) return true;
    }
  }
  return false;
}

function flanked(G, attacker, defender) {
  return G.units.some((u) => u.hp > 0 && u !== attacker && u.side === attacker.side &&
    dist(u, defender) === 1);
}

function captainAura(G, unit) {
  return unit.side === 'foe' && G.units.some((u) => u.hp > 0 && u.classId === 'captain' &&
    u !== unit && dist(u, unit) <= 2);
}

// The full forecast. mods[] names every reason the numbers moved, so
// the sidebar (and a miss) can always explain itself.
export function forecastAttack(G, attacker, defender, opts = {}) {
  const mods = [];
  let hit = 85;
  let dmg = attacker.dmg;
  const aTerr = terrainAt(G, attacker.x, attacker.y);
  const dTerr = terrainAt(G, defender.x, defender.y);
  if (attacker.side === 'hero' && G.campaign.bonus.hit) {
    hit += G.campaign.bonus.hit; mods.push(`+${G.campaign.bonus.hit} Signal Lens`);
  }
  if (aTerr.high) { hit += 15; dmg += 1; mods.push('+15 high stone, +1 dmg'); }
  if (nearLantern(G, attacker)) { hit += 10; mods.push('+10 lantern light'); }
  if (flanked(G, attacker, defender)) { hit += 10; mods.push('+10 flanked'); }
  if (!opts.ignoreCover) {
    if (dTerr.evade) { hit -= dTerr.evade; mods.push(`-${dTerr.evade} ${dTerr.name.toLowerCase()}`); }
    if (dTerr.cover) { dmg -= dTerr.cover; mods.push(`-${dTerr.cover} dmg reef cover`); }
  } else {
    mods.push('piercing: cover ignored');
  }
  if (captainAura(G, attacker)) { dmg += 1; mods.push('+1 Captain aura'); }
  const d = dist(attacker, defender);
  if (d >= 3) { hit -= 5 * (d - 2); mods.push(`-${5 * (d - 2)} long shot`); }
  hit = Math.max(30, Math.min(100, hit));
  dmg = Math.max(1, dmg);
  if (opts.counter) { dmg = Math.max(1, Math.ceil(dmg / 2)); mods.push('counter at half strength'); }
  const counter = canCounter(G, defender, attacker)
    ? forecastPlain(G, defender, attacker) : null;
  return { attacker, defender, hit, dmg, crit: 10, mods, counter, lethal: dmg >= defender.hp };
}

function forecastPlain(G, attacker, defender) {
  const dTerr = terrainAt(G, defender.x, defender.y);
  let hit = 85 - dTerr.evade;
  if (terrainAt(G, attacker.x, attacker.y).high) hit += 15;
  return { hit: Math.max(30, Math.min(100, hit)), dmg: Math.max(1, Math.ceil((attacker.dmg - dTerr.cover) / 2)) };
}

export function canCounter(G, defender, attacker) {
  if (defender.hp <= 0) return false;
  const [min, max] = defender.cls.range;
  const d = dist(defender, attacker);
  return d >= min && d <= max;
}

export function inRange(unit, target, rangeOverride) {
  const [min, max] = rangeOverride || unit.cls.range;
  const d = dist(unit, target);
  return d >= min && d <= max;
}

// Resolve one strike. Returns a small report; animation is the
// caller's job, numbers and log lines happen here.
export function resolveStrike(G, attacker, defender, opts = {}) {
  const fc = forecastAttack(G, attacker, defender, opts);
  const roll = rollPercent(G.campaign.rng);
  const report = { hit: roll <= fc.hit, crit: false, dmg: 0, killed: false, fc };
  if (!report.hit) {
    const why = fc.mods.find((m) => m.startsWith('-')) || 'the tide shifted';
    pushLog(G, `${attacker.name} misses ${defender.name} (${fc.hit}% — ${why.replace(/^-\d+ /, '')}).`, 'miss');
    addFloater(G, defender, 'MISS', '#9db4bd');
    if (attacker.side === 'hero') G.campaign.stats.misses++;
    return report;
  }
  report.crit = rollPercent(G.campaign.rng) <= fc.crit;
  report.dmg = fc.dmg + (report.crit ? 3 : 0);
  defender.hp -= report.dmg;
  defender.flash = 1; defender.shake = 1;
  addFloater(G, defender, `-${report.dmg}${report.crit ? ' CRIT' : ''}`,
    defender.side === 'hero' ? '#ff6b6b' : '#ffd97a');
  pushLog(G, `${attacker.name} hits ${defender.name} for ${report.dmg}${report.crit ? ' (crit!)' : ''}.`,
    defender.side === 'hero' ? 'bad' : 'good');
  if (attacker.side === 'hero') {
    G.campaign.stats.hits++;
    G.campaign.stats.damage += report.dmg;
  }
  if (attacker.cls.drain && attacker.hp > 0) {
    const heal = Math.floor(report.dmg / 2);
    if (heal > 0) {
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
      addFloater(G, attacker, `+${heal} drain`, '#e08ad0');
    }
  }
  if (defender.hp <= 0) {
    report.killed = true;
    defender.deadT = 0.001;
    pushLog(G, `${defender.name} ${defender.side === 'hero' ? 'falls!' : 'dissolves into brine.'}`,
      defender.side === 'hero' ? 'bad' : 'good');
    if (defender.side === 'foe') G.campaign.stats.kills++;
    else G.campaign.stats.heroesDown++;
  }
  return report;
}

export function resolveHeal(G, healer, target, amount) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  addFloater(G, target, `+${healed}`, '#7ee08a');
  pushLog(G, `${healer.name} mends ${target.name} (+${healed}).`, 'good');
  G.campaign.stats.heals += healed;
  return healed;
}

// Warden shove: push the foe up to 2 tiles away; walls, pillars and
// ember cracks at the end of the slide add bonus damage.
export function resolveShove(G, warden, foe) {
  const dx = Math.sign(foe.x - warden.x), dy = Math.sign(foe.y - warden.y);
  let steps = 0, bonus = 0;
  for (let i = 0; i < 2; i++) {
    const nx = foe.x + dx, ny = foe.y + dy;
    if (!inBoard(nx, ny) || terrainAt(G, nx, ny).blocked || unitAt(G, nx, ny)) { bonus = 2; break; }
    foe.x = nx; foe.y = ny; steps++;
    if (terrainAt(G, nx, ny).ember) bonus = 2;
  }
  const dmg = 4 + bonus;
  foe.hp -= dmg; foe.flash = 1; foe.shake = 1;
  addFloater(G, foe, `-${dmg} shoved`, '#ffd97a');
  pushLog(G, `${warden.name} shoves ${foe.name} ${steps} tile${steps === 1 ? '' : 's'} (-${dmg}${bonus ? ', hazard bonus' : ''}).`, 'good');
  G.campaign.stats.hits++; G.campaign.stats.damage += dmg;
  if (foe.hp <= 0) {
    foe.deadT = 0.001; G.campaign.stats.kills++;
    pushLog(G, `${foe.name} dissolves into brine.`, 'good');
  }
  return { dmg, killed: foe.hp <= 0 };
}

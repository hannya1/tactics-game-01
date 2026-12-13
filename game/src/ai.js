// Enemy brain: score every reachable tile against every hero it could
// strike from there (expected damage, kill bonus, terrain safety),
// take the best; otherwise advance on the nearest keeper through the
// safest ground. Deterministic given the board — no hidden rolls.

import { dist, movementRange, terrainAt } from './pathfinding.js';
import { forecastAttack, inRange } from './combat.js';
import { alive } from './state.js';

function tileSafety(G, x, y) {
  const t = terrainAt(G, x, y);
  let score = t.evade * 0.06 + t.cover * 1.2;
  if (t.high) score += 1.5;
  if (t.ember) score -= 6;
  if (t.lantern) score -= 1; // lantern light hurts the drowned
  return score;
}

export function planEnemyTurn(G, foe) {
  const spots = [...movementRange(G, foe, foe.movePts).values()];
  const heroes = alive(G, 'hero');
  let best = null;
  const ghost = { ...foe };
  for (const spot of spots) {
    ghost.x = spot.x; ghost.y = spot.y;
    for (const hero of heroes) {
      if (!inRange(ghost, hero)) continue;
      const fc = forecastAttack(G, ghost, hero);
      let score = (fc.hit / 100) * fc.dmg * 2 + tileSafety(G, spot.x, spot.y);
      if (fc.lethal) score += 14;
      if (hero.classId === 'mender') score += 1; // silence the bell
      if (hero.classId === 'archer') score += 1.2;
      score -= spot.cost * 0.15;
      if (!best || score > best.score) best = { score, spot, target: hero };
    }
  }
  if (best) return { path: best.spot.path, dest: best.spot, target: best.target };
  // No strike available: close the distance, preferring safe tiles and
  // keeping ranged foes at their preferred band.
  let advance = null;
  for (const spot of spots) {
    const nearest = Math.min(...heroes.map((h) => dist(spot, h)));
    const want = foe.cls.range[1] > 1 ? 3 : 1;
    let score = -Math.abs(nearest - want) * 3 + tileSafety(G, spot.x, spot.y) - spot.cost * 0.1;
    if (nearest === 0) score -= 20;
    if (!advance || score > advance.score) advance = { score, spot };
  }
  return { path: advance.spot.path, dest: advance.spot, target: null };
}

// The hero this foe most threatens right now — drawn as its intent
// marker so the player can plan around the coming activation.
export function enemyIntent(G, foe) {
  const heroes = alive(G, 'hero');
  if (!heroes.length) return null;
  const spots = [...movementRange(G, foe, foe.movePts).values()];
  let best = null;
  const ghost = { ...foe };
  for (const spot of spots) {
    ghost.x = spot.x; ghost.y = spot.y;
    for (const hero of heroes) {
      if (!inRange(ghost, hero)) continue;
      const fc = forecastAttack(G, ghost, hero);
      const score = (fc.hit / 100) * fc.dmg + (fc.lethal ? 10 : 0);
      if (!best || score > best.score) best = { score, hero, lethal: fc.lethal };
    }
  }
  return best;
}

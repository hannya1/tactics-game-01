// Campaign and battle state: unit creation, initiative order, the
// activation flow (one unit at a time, fastest first), round upkeep
// (lanterns heal, ember burns, cooldowns tick) and win/lose checks.

import { CLASSES, HERO_NAMES } from './config.js';
import { MAPS } from './maps.js';
import { terrainAt } from './pathfinding.js';
import { makeRng } from './random.js';

let nextId = 1;

export function makeUnit(classId, x, y, bonus) {
  const cls = CLASSES[classId];
  const hero = cls.hero;
  return {
    id: nextId++, classId, cls, x, y, px: x, py: y,
    side: hero ? 'hero' : 'foe',
    name: hero ? HERO_NAMES[classId] : cls.name,
    maxHp: cls.hp + (hero ? bonus.maxHp : 0),
    hp: cls.hp + (hero ? bonus.maxHp : 0),
    movePts: cls.move + (hero ? bonus.move : 0),
    dmg: cls.dmg + (hero ? bonus.dmg : 0),
    cooldown: 0, acted: false, flash: 0, shake: 0, deadT: 0,
  };
}

export function newCampaign(seed) {
  return {
    seed, rng: makeRng(seed), mapIndex: 0,
    bonus: { dmg: 0, move: 0, maxHp: 0, hit: 0, healAll: 0, cooldownCut: 0 },
    heroHp: null, // carried between maps: classId -> hp
    stats: { rounds: 0, hits: 0, misses: 0, damage: 0, heals: 0, kills: 0, heroesDown: 0 },
    boonsTaken: [],
  };
}

export function startMap(campaign) {
  const map = MAPS[campaign.mapIndex];
  const units = [];
  for (const [classId, x, y] of map.heroes) {
    const u = makeUnit(classId, x, y, campaign.bonus);
    if (campaign.heroHp && campaign.heroHp[classId] != null) {
      // A fallen keeper is relit at half strength for the next map;
      // the wounded carry their wounds (plus lantern rest).
      u.hp = campaign.heroHp[classId] <= 0
        ? Math.ceil(u.maxHp / 2)
        : Math.min(u.maxHp, campaign.heroHp[classId]);
    }
    units.push(u);
  }
  for (const [classId, x, y] of map.foes) units.push(makeUnit(classId, x, y, campaign.bonus));
  const G = {
    campaign, map, units, round: 1, order: [], turnIdx: 0,
    phase: 'intro', // intro | move | target | ability | anim | enemy | boon | won | lost | campaignWon
    active: null, selected: null, inspect: null, hover: null, cursor: { x: 1, y: 3 },
    moveTiles: null, targetTiles: [], forecast: null, abilityMode: null,
    log: [], floaters: [], projectiles: [], banner: null, bannerT: 0,
    undo: null, moved: false, showHelp: false, muted: false, time: 0,
    boonChoices: [], message: map.intro,
  };
  beginRound(G, true);
  pushLog(G, map.intro);
  return G;
}

export function alive(G, side) {
  return G.units.filter((u) => u.hp > 0 && (!side || u.side === side));
}

export function pushLog(G, text, tone) {
  G.log.push({ text, tone: tone || '' });
  if (G.log.length > 40) G.log.shift();
}

// Initiative: speed descending, heroes win ties, then stable by id.
export function computeOrder(G) {
  return alive(G).sort((a, b) =>
    b.cls.speed - a.cls.speed ||
    (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1));
}

export function beginRound(G, first) {
  if (!first) {
    G.round++;
    G.campaign.stats.rounds++;
    for (const u of alive(G)) {
      if (u.cooldown > 0) u.cooldown--;
      const t = terrainAt(G, u.x, u.y);
      if (t.lantern && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + 2);
        addFloater(G, u, '+2 lantern', '#ffd97a');
      }
      if (t.ember) {
        u.hp -= 2;
        addFloater(G, u, '-2 ember', '#ff7a45');
        pushLog(G, `${u.name} burns on the ember crack (-2).`, 'bad');
      }
    }
    pushLog(G, `— Round ${G.round} —`);
  }
  G.order = computeOrder(G);
  G.turnIdx = 0;
  for (const u of G.units) u.acted = false;
}

export function currentUnit(G) {
  while (G.turnIdx < G.order.length && G.order[G.turnIdx].hp <= 0) G.turnIdx++;
  return G.order[G.turnIdx] || null;
}

export function addFloater(G, unit, text, color) {
  G.floaters.push({ x: unit.x, y: unit.y, text, color, t: 0 });
}

// Returns 'won' | 'lost' | null for the current map.
export function battleOutcome(G) {
  if (alive(G, 'foe').length === 0) return 'won';
  if (alive(G, 'hero').length === 0) return 'lost';
  return null;
}

export function saveHeroHp(G) {
  const hp = {};
  for (const u of G.units) if (u.side === 'hero') hp[u.classId] = Math.max(0, u.hp);
  G.campaign.heroHp = hp;
}

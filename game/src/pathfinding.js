// Grid queries: terrain lookup, Dijkstra movement range with terrain
// costs, path reconstruction, Manhattan range rings and line tiles.

import { BOARD, TERRAIN } from './config.js';

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(G, x, y) {
  return TERRAIN[G.map.rows[y][x]] || TERRAIN['.'];
}

export function unitAt(G, x, y) {
  return G.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

// Every tile the unit can end a move on, with its cheapest cost and the
// path to walk. Occupied tiles block passage for foes, are passable
// (but not stoppable) for allies — classic tactics movement.
export function movementRange(G, unit, budget) {
  const best = new Map();
  const start = key(unit.x, unit.y);
  best.set(start, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
  const queue = [best.get(start)];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBoard(x, y)) continue;
      const t = terrainAt(G, x, y);
      if (t.blocked) continue;
      const occ = unitAt(G, x, y);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > budget) continue;
      const k = key(x, y);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, { x, y }] };
      best.set(k, node);
      queue.push(node);
    }
  }
  for (const [k, node] of best) {
    const occ = unitAt(G, node.x, node.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

// Tiles within [min, max] Manhattan range of a point (attack/heal ring).
export function rangeTiles(cx, cy, min, max) {
  const tiles = [];
  for (let y = 0; y < BOARD.rows; y++) {
    for (let x = 0; x < BOARD.cols; x++) {
      const d = Math.abs(x - cx) + Math.abs(y - cy);
      if (d >= min && d <= max) tiles.push({ x, y });
    }
  }
  return tiles;
}

// Threat area of a unit: every tile it could attack after moving.
// Used for the red danger overlay when a foe is inspected.
export function threatTiles(G, unit) {
  const out = new Set();
  const spots = movementRange(G, unit, unit.movePts);
  const [min, max] = unit.cls.range;
  for (const spot of spots.values()) {
    for (const t of rangeTiles(spot.x, spot.y, min, max)) out.add(key(t.x, t.y));
  }
  return out;
}

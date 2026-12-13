// Seeded PRNG (mulberry32) so a battle can be replayed from its seed
// and screenshots are deterministic.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rollPercent(rng) {
  return Math.floor(rng() * 100) + 1; // 1..100, hit when <= chance
}

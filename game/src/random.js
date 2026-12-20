// Seeded randomness. Every random choice in the game and in its check tools comes from here,
// so one seed replays a sortie, a valley or a screenshot exactly.

export function makeRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashInts(...ints) {
  let h = 0x811c9dc5;
  for (const n of ints) {
    h ^= n | 0;
    h = Math.imul(h, 0x01000193);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

export function hashString(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

function lattice(ix, seed) {
  return hashInts(ix, seed) / 4294967296 * 2 - 1;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

// Smooth value noise in one dimension, range about -1..1.
export function noise1(t, seed) {
  const i = Math.floor(t);
  const f = smooth(t - i);
  const a = lattice(i, seed);
  const b = lattice(i + 1, seed);
  return a + (b - a) * f;
}

// Smooth value noise in two dimensions, range about -1..1.
export function noise2(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  const v = (dx, dz) => hashInts(ix + dx, iz + dz, seed) / 4294967296 * 2 - 1;
  const a = v(0, 0) + (v(1, 0) - v(0, 0)) * fx;
  const b = v(0, 1) + (v(1, 1) - v(0, 1)) * fx;
  return a + (b - a) * fz;
}

export function range(rng, lo, hi) {
  return lo + (hi - lo) * rng();
}

export function pick(rng, list) {
  return list[Math.floor(rng() * list.length) % list.length];
}

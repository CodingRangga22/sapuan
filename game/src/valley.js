// The valley the jobs are flown in: the ground height, the hills that close it, the river, the
// neighbours' fields, the farm, the village and the roads. Everything here is decoration the
// eye uses to judge height and speed; the job field itself lives in fields.js.

import { makeRng, noise2, range, pick } from './random.js';
import { STRIP } from './fields.js';

const SEED = 4721;
const FLOOR = 900; // half-size of the flat valley floor, metres

const smoothstep = (a, b, t) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

// Ground height in metres. Flat where the work is done, rising into hills beyond the floor.
export function groundHeight(x, z) {
  const d = Math.max(Math.abs(x) * 0.95, Math.abs(z) * 0.8) + 40 * noise2(x / 400, z / 400, SEED);
  const rise = smoothstep(FLOOR, FLOOR + 900, d);
  if (rise <= 0) return 0;
  const ridges = 0.55 + 0.45 * noise2(x / 520, z / 520, SEED + 1) + 0.25 * noise2(x / 170, z / 170, SEED + 2);
  return rise * rise * 260 * ridges;
}

// River centre line x for a given z, and its half width.
export function riverX(z) {
  return -265 + 55 * Math.sin(z / 260) + 22 * Math.sin(z / 97 + 1.3);
}
export const RIVER_HALF = 13;

export const CROPS = {
  wheat: { base: '#d6b24c', row: '#bf9a3a' },
  rice: { base: '#7fb346', row: '#679a37' },
  cane: { base: '#5f9b3c', row: '#4e862f' },
  maize: { base: '#93a63c', row: '#7c8f2e' },
  fallow: { base: '#9a7a50', row: '#86683f' },
  sunflower: { base: '#e0c030', row: '#c9a522' },
  stubble: { base: '#c8a868', row: '#b39253' },
};

// Neighbours' fields: rectangles on the valley floor, striped along x or z.
function buildNeighbours() {
  const rng = makeRng(SEED + 9);
  const list = [];
  const blocks = [
    { x0: -760, x1: -330, z0: -760, z1: 760 },
    { x0: 330, x1: 760, z0: -760, z1: 60 },
    { x0: -300, x1: 760, z0: 420, z1: 780 },
    { x0: -300, x1: 200, z0: -780, z1: -380 },
  ];
  const names = ['wheat', 'rice', 'cane', 'maize', 'fallow', 'sunflower', 'stubble', 'rice', 'wheat'];
  for (const b of blocks) {
    let z = b.z0;
    while (z < b.z1 - 60) {
      const h = Math.min(b.z1 - z, range(rng, 110, 220));
      let x = b.x0;
      while (x < b.x1 - 60) {
        const w = Math.min(b.x1 - x, range(rng, 120, 240));
        const crop = pick(rng, names);
        list.push({ x0: x + 4, x1: x + w - 4, z0: z + 4, z1: z + h - 4, crop, alongX: rng() < 0.5, rowW: range(rng, 5, 9) });
        x += w;
      }
      z += h;
    }
  }
  return list.filter((f) => !(f.x1 > riverX((f.z0 + f.z1) / 2) - 30 && f.x0 < riverX((f.z0 + f.z1) / 2) + 30));
}

export const NEIGHBOURS = buildNeighbours();

// Irrigation ditches that catch the light along field borders.
export const DITCHES = [
  { x0: -330, x1: -326, z0: -760, z1: 760 },
  { x0: 326, x1: 330, z0: -760, z1: 60 },
  { x0: -300, x1: 760, z0: 414, z1: 418 },
  { x0: -300, x1: 200, z0: -378, z1: -374 },
];

export const ROADS = [
  { x0: 244, x1: 250, z0: -760, z1: 760 },
  { x0: 250, x1: 760, z0: 96, z1: 102 },
];

export const FARM = {
  house: { x: 300, z: -130, w: 14, d: 10, h: 6, roof: '#c0392b', wall: '#efe6d2' },
  barn: { x: 305, z: -92, w: 20, d: 14, h: 8, roof: '#8a3a2a', wall: '#b9a27e' },
  shed: { x: 272, z: -268, w: 26, d: 18, h: 7, roof: '#7d8a90', wall: '#c8c2b0' },
};

function buildVillage() {
  const rng = makeRng(SEED + 31);
  const houses = [];
  for (let k = 0; k < 26; k++) {
    const x = range(rng, 400, 640);
    const z = range(rng, 130, 330);
    const roofs = ['#c0392b', '#b5482f', '#a83a2c', '#6e7f86', '#c76a3a'];
    houses.push({ x, z, w: range(rng, 8, 13), d: range(rng, 7, 10), h: range(rng, 4, 6), roof: pick(rng, roofs), wall: '#ece3cf' });
  }
  return houses;
}
export const VILLAGE = buildVillage();
export const VILLAGE_ZONE = { x0: 380, x1: 660, z0: 110, z1: 350 };

// Loose trees: along the river banks and round the farm.
function buildTrees() {
  const rng = makeRng(SEED + 57);
  const trees = [];
  for (let z = -740; z < 740; z += 26) {
    const side = rng() < 0.5 ? -1 : 1;
    trees.push({ x: riverX(z) + side * (RIVER_HALF + range(rng, 4, 12)), z: z + range(rng, -8, 8), h: range(rng, 9, 15), r: range(rng, 3, 5) });
  }
  for (let k = 0; k < 14; k++) trees.push({ x: range(rng, 285, 340), z: range(rng, -170, -60), h: range(rng, 8, 13), r: range(rng, 3, 4.5) });
  return trees;
}
export const LOOSE_TREES = buildTrees();

export function stripMarks() {
  return { x: STRIP.x, half: STRIP.width / 2, z0: STRIP.z0, z1: STRIP.z1, threshold: STRIP.threshold };
}

export function onStrip(x, z) {
  return Math.abs(x - STRIP.x) <= STRIP.width / 2 + 2 && z >= STRIP.z0 && z <= STRIP.z1;
}

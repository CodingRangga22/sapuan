// The job grid: every field crossed with every job kind and every wind. A job is a row of data,
// never a hand-written mission, so the counts on the cover are the counts in this file.

import { FIELDS } from './fields.js';
import { WINDS } from './wind.js';

// load is what fills the hopper; rate is litres of load per hectare; settle is how fast it falls
// (m/s); drift scales how far wind carries it; band is wheel height in metres; speed in km/h.
// fan is how the load leaves the spreader: a water fan or a seed fan.
export const JOB_KINDS = [
  { id: 'broadcast', name: 'BROADCAST SEEDING', load: 'SEED', fan: 'seed', rate: 140, density: 0.75, settle: 6.5, drift: 0.3, band: [3, 8], speed: [155, 185], target: 'all', pay: 56 },
  { id: 'strip', name: 'STRIP SEEDING', load: 'SEED', fan: 'seed', rate: 170, density: 0.75, settle: 6.5, drift: 0.3, band: [2, 6], speed: [150, 180], target: 'strips', pay: 72 },
  { id: 'spot', name: 'SPOT RESEEDING', load: 'SEED', fan: 'seed', rate: 220, density: 0.75, settle: 6.0, drift: 0.35, band: [2, 5], speed: [140, 170], target: 'spots', pay: 118 },
  { id: 'pellets', name: 'FERTILISER PELLETS', load: 'PELLETS', fan: 'seed', rate: 230, density: 1.1, settle: 8.0, drift: 0.2, band: [3, 8], speed: [145, 175], target: 'all', pay: 58 },
  { id: 'irrigate', name: 'IRRIGATION TOP-UP', load: 'WATER', fan: 'water', rate: 180, density: 1.0, settle: 2.8, drift: 1.0, band: [2, 5], speed: [150, 180], target: 'dry', pay: 64 },
  { id: 'frost', name: 'FROST MIST BEFORE DAWN', load: 'WATER', fan: 'water', rate: 90, density: 1.0, settle: 1.8, drift: 1.3, band: [2, 4], speed: [140, 170], target: 'frost', pay: 80 },
  { id: 'firebreak', name: 'FIRE-BREAK WETTING', load: 'WATER', fan: 'water', rate: 350, density: 1.0, settle: 3.0, drift: 0.6, band: [2, 5], speed: [150, 180], target: 'edges', pay: 66 },
  { id: 'pollen', name: 'POLLINATION PASS', load: 'WATER', fan: 'water', rate: 100, density: 1.0, settle: 2.2, drift: 1.1, band: [2, 4.5], speed: [160, 190], target: 'bloom', pay: 136 },
];

export const MEDALS = [
  { id: 'covered', name: 'FIELD COVERED', test: 'at least 90% of the target reached' },
  { id: 'clean', name: 'CLEAN COVERAGE', test: 'under 5% of the load carried off the field by wind' },
  { id: 'unstruck', name: 'NOTHING STRUCK', test: 'no wire, tree, pole or tower touched' },
];

export function jobId(fieldId, kindId, windId) {
  return `${fieldId}/${kindId}/${windId}`;
}

export function buildJobs() {
  const jobs = [];
  let index = 0;
  for (const field of FIELDS) {
    for (const kind of JOB_KINDS) {
      for (const wind of WINDS) {
        jobs.push({ id: jobId(field.id, kind.id, wind.id), index, field: field.id, kind: kind.id, wind: wind.id, seed: 1009 + index * 7919 });
        index++;
      }
    }
  }
  return jobs;
}

export const JOBS = buildJobs();

export function kindById(id) {
  return JOB_KINDS.find((k) => k.id === id) ?? JOB_KINDS[0];
}

export function jobById(id) {
  return JOBS.find((j) => j.id === id) ?? JOBS[0];
}

// Spreader flow in litres per second: the rate laid on the nominal 20 m swath at mid-window speed.
export function spreaderFlow(kind) {
  const midSpeed = (kind.speed[0] + kind.speed[1]) / 2 / 3.6;
  return (kind.rate / 10000) * 20 * midSpeed;
}

export const CONTENT = {
  get jobs() { return JOBS.length; },
  fields: FIELDS.length,
  kinds: JOB_KINDS.length,
  winds: WINDS.length,
  medals: MEDALS.length,
};

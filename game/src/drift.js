// Where the load lands. Water and seed take time to fall from the spreader, and the wind carries
// them while they fall: the higher you fly, the wider and thinner the swath and the further it
// drifts. Whatever the wind carries off the field is load wasted, and costs the clean medal.

import { inField } from './fields.js';

export function swathWidth(kind, height) {
  const base = 22;
  const h = Math.max(0.3, height);
  return Math.min(40, Math.max(11, base * (0.62 + 0.13 * h)));
}

export function fallTime(kind, height) {
  return Math.max(0.25, (Math.max(0, height) + 0.8) / kind.settle);
}

// Ground offset of the swath centre from the point under the spreader, in metres.
export function driftOffset(kind, height, wind) {
  const t = fallTime(kind, height) * kind.drift;
  return { x: wind.x * t, z: wind.z * t };
}

// Below the band the fans do not meet and the swath goes patchy: 0 is even, 1 is stripes.
export function patchiness(kind, height) {
  const low = kind.band[0];
  return height >= low ? 0 : Math.min(1, (low - height) / low);
}

const SAMPLES = 9;

// Split this step's litres across the swath and say how much the wind put off the field.
export function offFieldShare(field, cx, cz, ax, az, width, litres) {
  let off = 0;
  const each = litres / SAMPLES;
  for (let i = 0; i < SAMPLES; i++) {
    const s = (i / (SAMPLES - 1) - 0.5) * width;
    if (!inField(field, cx + ax * s, cz + az * s)) off += each;
  }
  return off;
}

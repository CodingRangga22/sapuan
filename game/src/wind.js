// The four winds a job can be flown in, and the wind the aircraft and the falling load feel at a moment.
// Directions are compass degrees the wind blows FROM (0 north, 90 east). World x is east, z north.

import { noise1 } from './random.js';

export const WINDS = [
  { id: 'calm', name: 'CALM', speed: 0.6, gust: 0.3, lift: 0.15, fromDeg: 250, note: 'still air, the load falls where you lay it' },
  { id: 'breeze', name: 'BREEZE', speed: 4.0, gust: 0.9, lift: 0.35, fromDeg: 225, note: 'steady south-westerly, lead the line a little' },
  { id: 'gusty', name: 'GUSTY', speed: 5.0, gust: 3.2, lift: 0.9, fromDeg: 300, note: 'gusts toss a light aircraft out of the band' },
  { id: 'crosswind', name: 'CROSSWIND', speed: 7.0, gust: 1.3, lift: 0.4, fromDeg: 270, note: 'straight across the lines, crab and mind the ditch' },
];

export function windById(id) {
  return WINDS.find((w) => w.id === id) ?? WINDS[0];
}

// The wind vector at time t (seconds): horizontal x/z in m/s toward where it blows, and an
// updraft "up" in m/s that changes the wing's angle of attack.
export function windAt(wind, t, seed) {
  const rad = (wind.fromDeg * Math.PI) / 180;
  const gustSpeed = wind.gust * (0.65 * noise1(t * 0.31, seed) + 0.35 * noise1(t * 1.13, seed + 7));
  const veer = wind.gust * 0.035 * noise1(t * 0.17, seed + 3);
  const speed = Math.max(0, wind.speed + gustSpeed);
  const toX = -Math.sin(rad + veer);
  const toZ = -Math.cos(rad + veer);
  const up = wind.lift * (0.7 * noise1(t * 0.9, seed + 11) + 0.3 * noise1(t * 2.7, seed + 19));
  return { x: toX * speed, z: toZ * speed, up, speed };
}

export function windLabel(wind) {
  const kmh = Math.round(wind.speed * 3.6);
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const from = dirs[Math.round(wind.fromDeg / 45) % 8];
  return wind.id === 'calm' ? 'CALM' : `${wind.name} ${from} ${kmh} km/h`;
}

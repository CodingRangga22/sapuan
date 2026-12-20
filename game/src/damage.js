// Per-part damage and what it does to the handling and the spray. A bent boom half sprays less and
// unevenly, a nicked prop loses thrust, a torn wing drags and pulls to one side, bent gear makes the
// landing harder. Every strike changes how she flies for the rest of the sortie.

export const PARTS = [
  { id: 'boomL', name: 'BOOM L' },
  { id: 'boomR', name: 'BOOM R' },
  { id: 'wingL', name: 'WING L' },
  { id: 'wingR', name: 'WING R' },
  { id: 'prop', name: 'PROP' },
  { id: 'tail', name: 'TAIL' },
  { id: 'gear', name: 'GEAR' },
];

export function createDamage() {
  const d = {};
  for (const p of PARTS) d[p.id] = 1;
  d.strikes = 0;
  return d;
}

export function applyStrike(dmg, part, amount) {
  if (!(part in dmg)) return dmg;
  dmg[part] = Math.max(0, dmg[part] - amount);
  dmg.strikes++;
  return dmg;
}

// The effect block the flight model and the spreader read.
export function damageEffects(dmg) {
  const wingL = dmg.wingL, wingR = dmg.wingR;
  return {
    lift: 0.7 + 0.15 * (wingL + wingR),
    drag: 0.012 * (2 - wingL - wingR) + 0.01 * (1 - dmg.gear) + 0.006 * (2 - dmg.boomL - dmg.boomR),
    thrust: 0.55 + 0.45 * dmg.prop,
    rollAuthority: 0.6 + 0.4 * Math.min(wingL, wingR, 0.5 + dmg.tail / 2),
    rollBias: 0.35 * (wingL - wingR),
    sprayLeft: 0.25 + 0.75 * dmg.boomL,
    sprayRight: 0.25 + 0.75 * dmg.boomR,
  };
}

export function isWreck(dmg) {
  return dmg.wingL <= 0.05 || dmg.wingR <= 0.05 || dmg.tail <= 0.05 || dmg.gear <= 0 && dmg.prop <= 0.2;
}

export function worstPart(dmg) {
  let worst = null;
  for (const p of PARTS) if (dmg[p.id] < 1 && (!worst || dmg[p.id] < dmg[worst.id])) worst = p;
  return worst;
}

export function boomHealthy(dmg) {
  return dmg.boomL > 0.85 && dmg.boomR > 0.85;
}

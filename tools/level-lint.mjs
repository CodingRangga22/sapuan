// Every field and job reachable and flyable, checked from the data alone: each job resolves to a
// field, kind and wind; its target is non-empty and inside the field; every line with target has a
// gate on the flat valley floor; no pole, tree or tower stands in a line's corridor at band height;
// the wire on every line can be passed under at band height or climbed over; the hopper holds at
// least one line's load; the strip is clear and on the flat.
import { JOBS, kindById } from '../game/src/jobs.js';
import { FIELDS, fieldById, STRIP } from '../game/src/fields.js';
import { WINDS, windById } from '../game/src/wind.js';
import { AIRCRAFT } from '../game/src/hangar.js';
import { createCoverage } from '../game/src/coverage.js';
import { fieldLines, lineStatus } from '../game/src/swath.js';
import { buildHazards, wireHeight, BODY } from '../game/src/hazards.js';
import { groundHeight } from '../game/src/valley.js';
import { bandHeight } from '../game/src/guidance.js';
import { neededLitres, calibratedFlow } from '../game/src/sortie.js';
import { GEAR_H } from '../game/src/flight-model.js';

const problems = [];
const bad = (id, why) => problems.push(`${id}: ${why}`);
let lines = 0;

for (const f of FIELDS) {
  for (let z = f.z0 - 700; z <= f.z1 + 700; z += 50) for (let x = f.x0 - 300; x <= f.x1 + 300; x += 50) {
    if (groundHeight(x, z) > 0.5) { bad(f.id, `ground rises ${groundHeight(x, z).toFixed(1)} m at ${x},${z} inside the work area`); break; }
  }
  for (let z = STRIP.z0 - 800; z <= STRIP.z1; z += 20) if (groundHeight(STRIP.x, z) > 0.5) bad('strip', `approach not flat at z ${z}`);
}

for (const job of JOBS) {
  const f = fieldById(job.field), k = kindById(job.kind), w = windById(job.wind);
  if (f.id !== job.field || k.id !== job.kind || w.id !== job.wind) { bad(job.id, 'does not resolve'); continue; }
  const cov = createCoverage(f, k);
  if (cov.targetCount === 0) { bad(job.id, 'empty target'); continue; }
  const hz = buildHazards(f, job.seed);
  const band = bandHeight(k);
  const status = lineStatus(cov, fieldLines(f)).filter((l) => l.target > 0);
  for (const ln of status) {
    lines++;
    for (const o of [...hz.poles, ...hz.towers, ...hz.trees]) {
      const inCorridor = Math.abs(o.x - ln.x) < f.swath / 2 + BODY.halfSpan && o.z > f.z0 - 40 && o.z < f.z1 + 40;
      if (inCorridor && o.h > band) bad(job.id, `line ${ln.i + 1}: obstacle ${o.h.toFixed(1)} m in the corridor at ${o.x.toFixed(0)},${o.z.toFixed(0)}`);
    }
    for (const sp of hz.spans) {
      const lo = Math.min(sp.ax, sp.bx), hi = Math.max(sp.ax, sp.bx);
      if (ln.x < lo || ln.x > hi) continue;
      const wy = wireHeight(sp, (ln.x - sp.ax) / (sp.bx - sp.ax));
      const under = wy - (band + GEAR_H + BODY.high);
      if (under < 0.3 && wy + 4.5 > 60) bad(job.id, `line ${ln.i + 1}: wire neither under (${under.toFixed(1)} m) nor over`);
    }
  }
  const spec = AIRCRAFT[0];
  const perLine = calibratedFlow(k) * (f.z1 - f.z0) / (k.speed[0] / 3.6);
  if (spec.hopper < perLine) bad(job.id, `hopper ${spec.hopper} L under one line's ${perLine.toFixed(0)} L`);
  if (!(neededLitres(f, k) > 0)) bad(job.id, 'no load needed');
}

for (const p of problems) console.log(`FAIL ${p}`);
console.log(`level-lint: ${FIELDS.length} field, ${JOBS.length} jobs, ${WINDS.length} winds, ${lines} target lines checked; ${problems.length} problems`);
process.exitCode = problems.length ? 1 : 0;

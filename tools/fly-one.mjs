// Fly one job with the autopilot and print a trace every few seconds (debug aid).
import { createSortie, stepSortie, choose, sortieSummary, DT } from '../game/src/sortie.js';
import { createAutopilot, autopilotControls, autopilotChoice } from '../game/src/autopilot.js';
import { JOBS } from '../game/src/jobs.js';

const id = process.argv[2] ?? JOBS[0].id;
const every = Number(process.argv[3] ?? 5);
const s = createSortie({ jobId: id });
const ap = createAutopilot();
let next = 0;
while (s.phase !== 'done') {
  if (s.decision && s.decision.chosen == null) choose(s, autopilotChoice(s));
  stepSortie(s, autopilotControls(s, ap), DT);
  if (s.t >= next) {
    next += every;
    const a = s.ac;
    console.log(`${s.t.toFixed(0).padStart(4)} ${s.phase.padEnd(8)} x${a.x.toFixed(0).padStart(5)} z${a.z.toFixed(0).padStart(5)} agl${a.agl.toFixed(1).padStart(6)} V${(a.V*3.6).toFixed(0).padStart(4)} hdg${(a.psi*57.3).toFixed(0).padStart(5)} bank${(a.phi*57.3).toFixed(0).padStart(4)} L${s.hopper.litres.toFixed(0).padStart(5)} err${(s.pathError??0).toFixed(0).padStart(4)} line${s.path?.line?.i ?? '-'} thr${a.throttle.toFixed(2)}`);
  }
}
const sum = sortieSummary(s);
console.log(JSON.stringify({ by: sum.finishedBy, share: +sum.share.toFixed(3), drift: +sum.drift.toFixed(3), strikes: sum.strikes, landing: sum.landing?.verdict, crashed: sum.crashed, trips: sum.trips, t: Math.round(sum.time) }));
for (const e of s.events.filter(e => e.type !== 'plan')) console.log(e.type, Math.round(e.t), e.what ?? e.verdict ?? e.id ?? '', e.n ?? '');

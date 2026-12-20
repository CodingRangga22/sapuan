// Every job flown and finished by the autopilot, with no human input: take-off, every swath line,
// the headland turns, the decisions, the landing and any reload. Prints one line per failure and
// a summary; exits 1 if any job fails.
import { createSortie, stepSortie, choose, sortieSummary, DT } from '../game/src/sortie.js';
import { createAutopilot, autopilotControls, autopilotChoice } from '../game/src/autopilot.js';
import { JOBS } from '../game/src/jobs.js';
import { debrief } from '../game/src/career.js';

export function flyJob(jobId, controlsFor) {
  const s = createSortie({ jobId });
  const ap = createAutopilot();
  while (s.phase !== 'done') {
    if (s.decision && s.decision.chosen == null) choose(s, autopilotChoice(s));
    stepSortie(s, controlsFor ? controlsFor(s, ap) : autopilotControls(s, ap), DT);
  }
  return s;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('autopilot-check.mjs')) {
  const only = process.argv[2];
  let pass = 0, fail = 0, medals = 0, time = 0, share = 0, trips = 0;
  const grades = {};
  for (const job of JOBS) {
    if (only && !job.id.includes(only)) continue;
    const s = flyJob(job.id);
    const sum = sortieSummary(s);
    const rep = debrief(sum, s.kind, s.field);
    const ok = sum.finishedBy === 'complete' && !sum.crashed && sum.landing && sum.landing.onStrip;
    if (ok) pass++; else { fail++; console.log(`FAIL ${job.id}: ${sum.finishedBy} ${sum.crashed ?? ''} share ${(sum.share * 100).toFixed(0)}% ${sum.landing?.verdict ?? 'no landing'} t ${Math.round(sum.time)}`); }
    medals += rep.medals.filter(Boolean).length;
    time += sum.time; share += sum.share; trips += sum.trips;
    const g = sum.landing?.grade ?? '-'; grades[g] = (grades[g] ?? 0) + 1;
    if (process.env.VERBOSE) console.log(`${job.id.padEnd(34)} ${(sum.share*100).toFixed(0)}% drift ${(sum.drift*100).toFixed(1)}% strikes ${sum.strikes} trips ${sum.trips} ${sum.landing?.grade ?? '-'} ${Math.round(sum.time)}s medals ${rep.medals.map(Number).join('')}`);
  }
  const n = pass + fail;
  console.log(`autopilot-check: ${pass}/${n} jobs finished and landed; mean cover ${(share / n * 100).toFixed(1)}%, mean ${Math.round(time / n)} s, ${trips} trips, landing grades ${JSON.stringify(grades)}, medals ${medals}/${n * 3}`);
  process.exitCode = fail ? 1 : 0;
}

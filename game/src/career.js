// The career board: what each job paid, which of its three medals are won, and the purse. A sortie's
// summary becomes a debrief here: coverage, drift, strikes and the landing turn into medals and
// pay, with the fines and repairs taken off in plain lines.

import { JOBS, JOB_KINDS, MEDALS } from './jobs.js';
import { fieldArea } from './fields.js';

const KEY = 'sapuan-career-v1';

export function createCareer() {
  return { purse: 0, flown: 0, medals: {}, best: {} };
}

export function loadCareer(storage) {
  try {
    const raw = storage?.getItem(KEY);
    if (raw) return { ...createCareer(), ...JSON.parse(raw) };
  } catch { /* a broken save starts a fresh career */ }
  return createCareer();
}

export function saveCareer(storage, career) {
  try { storage?.setItem(KEY, JSON.stringify(career)); } catch { /* private mode: play on unsaved */ }
}

export function medalsFor(sum) {
  if (sum.crashed) return [false, false, false];
  const covered = sum.share >= 0.9;
  const clean = sum.drift < 0.05 && sum.sensitive < 2 && sum.dropped > 0;
  const unstruck = sum.strikes === 0;
  return [covered, clean, unstruck];
}

export function debrief(sum, kind, field) {
  const medals = medalsFor(sum);
  const ha = Math.min(fieldArea(field), sum.target * 4) / 10000;
  const lines = [];
  let pay = Math.round(kind.pay * ha * sum.share);
  lines.push({ label: `${Math.round(sum.share * 100)}% of the target covered`, value: pay });
  medals.forEach((won, k) => { if (won) { lines.push({ label: `${MEDALS[k].name} medal`, value: 60 }); pay += 60; } });
  if (sum.sensitive > 0.5) {
    const fine = Math.round(sum.sensitive * 1.5);
    lines.push({ label: `drift onto the orchard, ditch or village (${Math.round(sum.sensitive)} L)`, value: -fine });
    pay -= fine;
  }
  if (sum.strikes > 0) {
    const repair = 45 * sum.strikes;
    lines.push({ label: `repairs after ${sum.strikes} strike${sum.strikes > 1 ? 's' : ''}`, value: -repair });
    pay -= repair;
  }
  if (sum.landing && !sum.crashed) {
    const bonus = { A: 40, B: 25, C: 10 }[sum.landing.grade] ?? 0;
    if (bonus) { lines.push({ label: `landing graded ${sum.landing.grade}`, value: bonus }); pay += bonus; }
  }
  if (sum.crashed) { lines.push({ label: 'aircraft written off - the insurer pays nothing', value: -pay }); pay = 0; }
  return { medals, pay, lines };
}

export function recordJob(career, jobId, report) {
  const had = career.medals[jobId] ?? 0;
  let bits = had;
  report.medals.forEach((won, k) => { if (won) bits |= 1 << k; });
  career.medals[jobId] = bits;
  career.best[jobId] = Math.max(career.best[jobId] ?? 0, report.pay);
  career.purse += report.pay;
  career.flown++;
  return career;
}

export function medalCount(career) {
  let n = 0;
  for (const bits of Object.values(career.medals)) n += (bits & 1) + ((bits >> 1) & 1) + ((bits >> 2) & 1);
  return n;
}

export const TOTALS = {
  jobs: JOBS.length,
  kinds: JOB_KINDS.length,
  medals: JOBS.length * MEDALS.length,
};

// Landing back on the strip, graded. A touchdown is judged on sink rate, bank, where on the strip
// she met the ground and how far off the centre line; the verdict line says what happened in
// plain words, and a touchdown hard or banked enough is a crash.

import { STRIP } from './fields.js';
import { onStrip } from './valley.js';
import { inField } from './fields.js';

const DEG = 180 / Math.PI;

export function gradeTouchdown(ev, field) {
  const sink = Math.max(0, ev.sink);
  const bankDeg = Math.abs(ev.bank * DEG);
  const strip = onStrip(ev.x, ev.z);
  const north = Math.cos(ev.psi) >= 0;
  const past = north ? ev.z - STRIP.threshold : -STRIP.threshold - ev.z;
  const offCentre = Math.abs(ev.x - STRIP.x);
  if (sink > 4.2 || bankDeg > 26 || (ev.pitch < -0.12 && sink > 2)) {
    return { crash: true, onStrip: strip, grade: 'X', score: 0, sink, bankDeg, past, verdict: `CRASHED - ${sink.toFixed(1)} m/s down, ${bankDeg.toFixed(0)}\u00b0 of bank` };
  }
  if (!strip) {
    const crop = inField(field, ev.x, ev.z);
    return {
      crash: false, onStrip: false, grade: crop ? 'D' : 'F', score: crop ? 20 : 5, sink, bankDeg, past,
      gearHit: crop ? 0.25 : 0.45,
      verdict: crop ? `WHEELS IN THE CROP - ${sink.toFixed(1)} m/s` : `OFF THE STRIP - ${sink.toFixed(1)} m/s, gear bent`,
    };
  }
  let score = 100;
  score -= Math.max(0, sink - 0.8) * 22;
  score -= Math.max(0, bankDeg - 3) * 3;
  score -= Math.max(0, offCentre - 2) * 4;
  if (past < 20) score -= (20 - past) * 0.8;
  if (past > 220) score -= (past - 220) * 0.15;
  score = Math.max(0, Math.min(100, score));
  const grade = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : 'D';
  const word = grade === 'A' ? 'GREASED IT' : grade === 'B' ? 'GOOD LANDING' : grade === 'C' ? 'FIRM ARRIVAL' : 'HARD LANDING';
  return {
    crash: false, onStrip: true, grade, score: Math.round(score), sink, bankDeg, past,
    gearHit: sink > 2.6 ? 0.2 : 0,
    verdict: `${word} - ${sink.toFixed(1)} m/s, ${bankDeg.toFixed(0)}\u00b0 bank, ${Math.round(past)} m past the threshold`,
  };
}

export function stoppedOnStrip(ac) {
  return ac.onGround && ac.V < 0.6 && onStrip(ac.x, ac.z);
}

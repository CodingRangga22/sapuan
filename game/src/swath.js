// The swath lines across a field: where each lies, which still need load, which comes next, and
// the cross-track error the lightbar shows while you fly one.

import { lineShare } from './coverage.js';

export function fieldLines(field) {
  const n = Math.round((field.x1 - field.x0) / field.swath);
  const lines = [];
  for (let i = 0; i < n; i++) {
    const x = field.x0 + (i + 0.5) * field.swath;
    lines.push({ i, x, x0: x - field.swath / 2, x1: x + field.swath / 2 });
  }
  return lines;
}

export function lineStatus(cov, lines) {
  return lines.map((ln) => {
    const s = lineShare(cov, ln.x0, ln.x1);
    return { i: ln.i, x: ln.x, target: s.target, share: s.share, done: s.target === 0 || s.share >= 0.9 };
  });
}

// The next line to fly: the open line nearest the last one, flown the opposite way. skip lists
// lines the pilot chose to leave.
export function nextLine(field, cov, lastIndex, lastDir, skip = []) {
  const lines = fieldLines(field);
  const status = lineStatus(cov, lines);
  const open = status.filter((s) => !s.done && s.target > 0 && !skip.includes(s.i));
  if (open.length === 0) return null;
  const from = lastIndex ?? lines.length - 1;
  open.sort((a, b) => Math.abs(a.i - from) - Math.abs(b.i - from) || b.i - a.i);
  const pick = open[0];
  const dir = lastDir ? -lastDir : 1;
  return makeLine(field, pick.i, dir);
}

export function makeLine(field, index, dir) {
  const x = field.x0 + (index + 0.5) * field.swath;
  const entryZ = dir > 0 ? field.z0 : field.z1;
  const exitZ = dir > 0 ? field.z1 : field.z0;
  return { i: index, x, dir, entryZ, exitZ, heading: dir > 0 ? 0 : Math.PI };
}

// Cross-track error in metres, positive when the aircraft is right of the line as flown.
export function crossTrack(line, x) {
  return (x - line.x) * line.dir;
}

// Metres flown along the line from its entry edge (negative before the field).
export function alongTrack(line, z) {
  return (z - line.entryZ) * line.dir;
}

export function lineLength(field) {
  return field.z1 - field.z0;
}

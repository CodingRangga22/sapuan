// The headland turn: from the end of one line, climb, turn away, reverse and come back down onto the
// next line. Planned as the shortest turn-straight-turn path at the radius the aircraft can fly at
// her present weight, so a heavy hopper makes the turn wider and longer. The same path is the cue
// the HUD draws and the line the autopilot follows.

const TAU = Math.PI * 2;
const mod = (a) => ((a % TAU) + TAU) % TAU;

// World heading (clockwise from north) <-> math angle (counter-clockwise from east).
const toMath = (psi) => Math.PI / 2 - psi;
const toPsi = (a) => Math.PI / 2 - a;

function centres(x, y, a, r) {
  return {
    L: { x: x - r * Math.sin(a), y: y + r * Math.cos(a) },
    R: { x: x + r * Math.sin(a), y: y - r * Math.cos(a) },
  };
}

function candidates(s, e, r) {
  const cs = centres(s.x, s.y, s.a, r);
  const ce = centres(e.x, e.y, e.a, r);
  const out = [];
  {
    const dx = ce.L.x - cs.L.x, dy = ce.L.y - cs.L.y;
    const phi = Math.atan2(dy, dx);
    out.push({ kind: 'LSL', segs: [['L', mod(phi - s.a) * r], ['S', Math.hypot(dx, dy)], ['L', mod(e.a - phi) * r]] });
  }
  {
    const dx = ce.R.x - cs.R.x, dy = ce.R.y - cs.R.y;
    const phi = Math.atan2(dy, dx);
    out.push({ kind: 'RSR', segs: [['R', mod(s.a - phi) * r], ['S', Math.hypot(dx, dy)], ['R', mod(phi - e.a) * r]] });
  }
  {
    const dx = ce.R.x - cs.L.x, dy = ce.R.y - cs.L.y;
    const d = Math.hypot(dx, dy);
    if (d >= 2 * r) {
      const S = Math.sqrt(d * d - 4 * r * r);
      const phi = Math.atan2(dy, dx) + Math.atan2(2 * r, S);
      out.push({ kind: 'LSR', segs: [['L', mod(phi - s.a) * r], ['S', S], ['R', mod(phi - e.a) * r]] });
    }
  }
  {
    const dx = ce.L.x - cs.R.x, dy = ce.L.y - cs.R.y;
    const d = Math.hypot(dx, dy);
    if (d >= 2 * r) {
      const S = Math.sqrt(d * d - 4 * r * r);
      const phi = Math.atan2(dy, dx) - Math.atan2(2 * r, S);
      out.push({ kind: 'RSL', segs: [['R', mod(s.a - phi) * r], ['S', S], ['L', mod(e.a - phi) * r]] });
    }
  }
  return out;
}

function walk(start, segs, r, step) {
  const pts = [];
  let { x, y, a } = start;
  pts.push({ x, z: y, psi: toPsi(a) });
  for (const [type, len] of segs) {
    const n = Math.max(1, Math.ceil(len / step));
    const ds = len / n;
    if (type === 'S') {
      for (let k = 0; k < n; k++) {
        x += ds * Math.cos(a);
        y += ds * Math.sin(a);
        pts.push({ x, z: y, psi: toPsi(a) });
      }
    } else {
      const left = type === 'L';
      const c = left ? { x: x - r * Math.sin(a), y: y + r * Math.cos(a) } : { x: x + r * Math.sin(a), y: y - r * Math.cos(a) };
      for (let k = 0; k < n; k++) {
        a += (left ? 1 : -1) * (ds / r);
        x = left ? c.x + r * Math.sin(a) : c.x - r * Math.sin(a);
        y = left ? c.y - r * Math.cos(a) : c.y + r * Math.cos(a);
        pts.push({ x, z: y, psi: toPsi(a), turn: left ? -1 : 1 });
      }
    }
  }
  return pts;
}

// Shortest path from pose (x, z, psi) to pose (x, z, psi) at radius r, as points every `step` m.
export function planPath(from, to, r, step = 4) {
  const s = { x: from.x, y: from.z, a: toMath(from.psi) };
  const e = { x: to.x, y: to.z, a: toMath(to.psi) };
  let best = null;
  for (const c of candidates(s, e, r)) {
    const total = c.segs.reduce((sum, [, len]) => sum + len, 0);
    if (!best || total < best.total) best = { ...c, total };
  }
  const points = walk(s, best.segs, r, step);
  return { kind: best.kind, length: best.total, radius: r, points };
}

export const GATE = 230; // metres of straight approach before the field edge

// The whole headland turn onto `line`: path to its gate, then straight down the line and out.
export function planTurn(pose, line, field, radius, gate = GATE) {
  const gateZ = line.entryZ - line.dir * gate;
  const path = planPath(pose, { x: line.x, z: gateZ, psi: line.heading }, radius);
  const runOut = line.exitZ + line.dir * 60;
  const n = Math.ceil(Math.abs(runOut - gateZ) / 4);
  for (let k = 1; k <= n; k++) {
    path.points.push({ x: line.x, z: gateZ + line.dir * 4 * k, psi: line.heading, onLine: true });
  }
  path.line = line;
  path.gateIndex = path.points.length - n - 1;
  return path;
}

// Nearest path point at or after `from`, looking a bounded way ahead.
export function nearestOnPath(path, x, z, from = 0) {
  let best = from;
  let bestD = Infinity;
  const end = Math.min(path.points.length, from + 120);
  for (let k = Math.max(0, from - 4); k < end; k++) {
    const p = path.points[k];
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bestD) { bestD = d; best = k; }
  }
  return { index: best, distance: Math.sqrt(bestD) };
}

// The cue the pilot sees: which way the turn goes next and how much of it is left.
export function turnCue(path, index) {
  if (!path) return null;
  const pts = path.points;
  if (index >= path.gateIndex) return { text: 'ON THE LINE', dir: 0 };
  let k = index;
  while (k < path.gateIndex && !pts[k].turn) k++;
  const dir = pts[k]?.turn ?? 0;
  let turned = 0;
  while (k < path.gateIndex && pts[k].turn === dir) {
    turned += 4 / path.radius;
    k++;
  }
  const deg = Math.round((turned * 180) / Math.PI / 5) * 5;
  if (dir === 0) return { text: 'STRAIGHT TO THE GATE', dir: 0 };
  return { text: `${dir < 0 ? 'LEFT' : 'RIGHT'} ${deg}\u00b0`, dir };
}

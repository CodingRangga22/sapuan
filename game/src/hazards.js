// What the aircraft can hit at three metres: power wires sagging between poles, the windbreak
// trees, the poles themselves and the irrigation tower. Built from a field's data, checked every
// step against the path the aircraft flew, and read ahead for the "under or over" decision.

import { makeRng, range } from './random.js';

// Height of a sagging wire span at fraction u (0..1) along it.
export function wireHeight(span, u) {
  return span.h - span.sag * 4 * u * (1 - u);
}

export function buildHazards(field, seed = 77) {
  const rng = makeRng(seed);
  const spans = [];
  const poles = [];
  for (const line of field.wires) {
    for (let k = 0; k < line.poles.length; k++) {
      const [x, z] = line.poles[k];
      poles.push({ x, z, h: line.h + 0.8 });
      if (k > 0) {
        const [ax, az] = line.poles[k - 1];
        spans.push({ ax, az, bx: x, bz: z, h: line.h, sag: line.sag * (Math.hypot(x - ax, z - az) / 240) });
      }
    }
  }
  const trees = [];
  for (const wb of field.windbreaks) {
    const len = Math.hypot(wb.bx - wb.ax, wb.bz - wb.az);
    const n = Math.max(1, Math.round(len / wb.spacing));
    for (let k = 0; k <= n; k++) {
      const u = k / n;
      trees.push({
        x: wb.ax + (wb.bx - wb.ax) * u + range(rng, -1.5, 1.5),
        z: wb.az + (wb.bz - wb.az) * u + range(rng, -1.5, 1.5),
        h: wb.h * range(rng, 0.92, 1.08),
        r: range(rng, 3.2, 4.4),
      });
    }
  }
  const towers = field.towers.map((t) => ({ ...t, r: 4 }));
  return { spans, poles, trees, towers, struck: new Set() };
}

const BODY_LOW = 1.5;  // wheels and boom below the reference point
const BODY_HIGH = 1.9; // fin tip above it
const HALF_SPAN = 7.6;

function segCross(p0x, p0z, p1x, p1z, ax, az, bx, bz) {
  const rx = p1x - p0x, rz = p1z - p0z, sx = bx - ax, sz = bz - az;
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((ax - p0x) * sz - (az - p0z) * sx) / den;
  const u = ((ax - p0x) * rz - (az - p0z) * rx) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u };
}

// Strikes along the step from prev to the aircraft's present position.
export function checkStrikes(hz, prev, ac) {
  const out = [];
  for (let k = 0; k < hz.spans.length; k++) {
    const s = hz.spans[k];
    const c = segCross(prev.x, prev.z, ac.x, ac.z, s.ax, s.az, s.bx, s.bz);
    if (!c) continue;
    const y = prev.y + (ac.y - prev.y) * c.t;
    const wy = wireHeight(s, c.u);
    if (wy > y - BODY_LOW && wy < y + BODY_HIGH) {
      const rel = wy - y;
      const part = rel < -0.5 ? (ac.phi > 0 ? 'boomR' : 'boomL') : rel < 0.7 ? 'prop' : 'tail';
      out.push({ type: 'strike', what: 'wire', part, amount: part === 'prop' ? 0.35 : 0.5, x: ac.x, z: ac.z, clearance: 0 });
    }
  }
  const near = (list, kind, reach, amountFor) => {
    for (let k = 0; k < list.length; k++) {
      const o = list[k];
      const key = `${kind}${k}`;
      if (hz.struck.has(key)) continue;
      const d = Math.hypot(ac.x - o.x, ac.z - o.z);
      if (d < o.r + reach && ac.y - BODY_LOW < o.h) {
        hz.struck.add(key);
        const side = ((o.x - ac.x) * Math.cos(ac.psi) - (o.z - ac.z) * Math.sin(ac.psi)) > 0 ? 'R' : 'L';
        out.push({ type: 'strike', what: kind, part: kind === 'tower' ? 'gear' : `wing${side}`, amount: amountFor(d, o), x: o.x, z: o.z });
      }
    }
  };
  near(hz.trees, 'tree', HALF_SPAN * 0.7, () => 0.3);
  near(hz.poles, 'pole', HALF_SPAN * 0.8, () => 0.55);
  near(hz.towers, 'tower', HALF_SPAN * 0.6, () => 1.2);
  return out;
}

// The next wire span the aircraft will cross on its present track within `range` metres, with the
// clearance the wheels and fin will have if she holds her height.
export function wireAhead(hz, ac, look = 320) {
  const fx = ac.x + Math.sin(ac.psi) * look;
  const fz = ac.z + Math.cos(ac.psi) * look;
  let best = null;
  for (const s of hz.spans) {
    const c = segCross(ac.x, ac.z, fx, fz, s.ax, s.az, s.bx, s.bz);
    if (!c) continue;
    const dist = c.t * look;
    if (!best || dist < best.dist) {
      const wy = wireHeight(s, c.u);
      best = { dist, wireY: wy, under: wy - (ac.y + BODY_HIGH), over: ac.y - BODY_LOW - wy };
    }
  }
  return best;
}

export const BODY = { low: BODY_LOW, high: BODY_HIGH, halfSpan: HALF_SPAN };

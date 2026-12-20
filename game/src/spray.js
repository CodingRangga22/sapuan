// The spreader at work: litres leave the hopper, fall through the wind and land as a swath on the
// coverage grid; what lands off the field, on the orchard, the ditch or the village is tallied. The
// droplets and seeds the camera sees are a particle fan behind the boom that drifts and settles.

import { makeRng } from './random.js';
import { drainHopper } from './hopper.js';
import { swathWidth, driftOffset, patchiness, offFieldShare } from './drift.js';
import { sweep } from './coverage.js';
import { VILLAGE_ZONE } from './valley.js';

export const BOOM_HALF = 6.4;   // half length of the boom, metres
const BOOM_DROP = 1.25;         // boom below the reference point
const MAX_PARTICLES = 1100;

export function createSpray(seed, visual = true) {
  return { rng: makeRng(seed), visual, particles: [], prev: null, orchard: 0, ditch: 0, village: 0, high: 0, emit: 0 };
}

// Where the load leaving the boom right now will land: swath centre, width and across-axis.
export function landingSwath(ac, kind, wind) {
  const h = Math.max(0, ac.agl);
  const off = driftOffset(kind, h, wind);
  return { x: ac.x + off.x, z: ac.z + off.z, width: swathWidth(kind, h), ax: Math.cos(ac.psi), az: -Math.sin(ac.psi), off };
}

function inRect(r, x, z) {
  return r && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
}

export function laySpray(spray, s, dt) {
  const { ac, kind, hopper, cov, field } = s;
  const fx = s.effects;
  const out = drainHopper(hopper, dt, fx.sprayLeft, fx.sprayRight);
  const g = landingSwath(ac, kind, s.windNow);
  if (out.total > 0) {
    if (ac.agl > 25 || ac.onGround) {
      spray.high += out.total;
      cov.wasted += out.total;
    } else if (spray.prev) {
      const p = spray.prev;
      const dist = Math.hypot(g.x - p.x, g.z - p.z);
      if (dist > 0.01) {
        const width = (g.width + p.width) / 2;
        const perM2 = out.total / (dist * width);
        const uneven = 1 - Math.min(fx.sprayLeft, fx.sprayRight) / Math.max(fx.sprayLeft, fx.sprayRight);
        const patchy = Math.max(patchiness(kind, ac.agl), uneven);
        sweep(cov, { x: p.x, z: p.z }, { x: p.ax, z: p.az }, p.width, { x: g.x, z: g.z }, { x: g.ax, z: g.az }, g.width, perM2, patchy);
        const off = offFieldShare(field, g.x, g.z, g.ax, g.az, g.width, out.total);
        cov.offField += off;
        for (let k = -1; k <= 1; k++) {
          const sx = g.x + g.ax * k * g.width * 0.45, sz = g.z + g.az * k * g.width * 0.45;
          const share = out.total / 3;
          if (inRect(field.orchard, sx, sz)) spray.orchard += share;
          if (inRect(field.ditch, sx, sz)) spray.ditch += share;
          if (inRect(VILLAGE_ZONE, sx, sz)) spray.village += share;
        }
      }
    }
  }
  spray.prev = out.total > 0 ? { x: g.x, z: g.z, width: g.width, ax: g.ax, az: g.az } : null;
  if (spray.visual) moveParticles(spray, s, out.total, dt);
  return out.total;
}

// Share of everything dropped that the wind carried off the field.
export function driftShare(s) {
  const dropped = s.hopper.dropped;
  return dropped > 0 ? (s.cov.offField + s.cov.wasted) / dropped : 0;
}

function moveParticles(spray, s, litres, dt) {
  const { ac, kind } = s;
  const wind = s.windNow;
  const rng = spray.rng;
  const seedFan = kind.fan === 'seed';
  if (litres > 0) {
    spray.emit += dt * (seedFan ? 260 : 420);
    const fx = s.effects;
    const rx = Math.cos(ac.psi), rz = -Math.sin(ac.psi);
    const fwx = Math.sin(ac.psi), fwz = Math.cos(ac.psi);
    while (spray.emit >= 1 && spray.particles.length < MAX_PARTICLES) {
      spray.emit -= 1;
      const side = rng() * 2 - 1;
      if (side < 0 && rng() > fx.sprayLeft) continue;
      if (side > 0 && rng() > fx.sprayRight) continue;
      const along = side * BOOM_HALF;
      const fan = seedFan ? 9 : 4;
      spray.particles.push({
        x: ac.x + rx * along - fwx * 1.2,
        y: ac.y - BOOM_DROP,
        z: ac.z + rz * along - fwz * 1.2,
        vx: ac.gx * 0.35 + rx * side * fan * rng(),
        vy: -kind.settle * (0.4 + 0.5 * rng()),
        vz: ac.gz * 0.35 + rz * side * fan * rng(),
        age: 0,
        landed: -1,
        size: seedFan ? 0.18 + 0.12 * rng() : 0.5 + 0.8 * rng(),
      });
    }
  } else spray.emit = 0;
  const keep = [];
  const relax = Math.min(1, 2.6 * dt);
  for (const p of spray.particles) {
    p.age += dt;
    if (p.landed < 0) {
      p.vx += (wind.x * kind.drift - p.vx) * relax;
      p.vz += (wind.z * kind.drift - p.vz) * relax;
      p.vy += (-kind.settle - p.vy) * relax;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (!seedFan) p.size += dt * 0.7;
      if (p.y <= s.groundAt(p.x, p.z) + 0.05) p.landed = p.age;
    }
    const life = p.landed < 0 ? 6 : p.landed + (seedFan ? 0.5 : 0.9);
    if (p.age < life) keep.push(p);
  }
  spray.particles = keep;
}

// The duster in 3D: fuselage, cowling and prop disc, the yellow hopper ahead of the cockpit, a low
// wing braced by struts, the tail, fat tyres on sprung legs and a spray boom with its nozzles under
// the trailing edge. Built once from boxes and plates, turned by heading, pitch and bank each frame,
// lit by the sun, and dropped onto the ground as a shadow that tells the pilot her height.

import { SUN, toCam, rgb, shade, hexRgb, pushItem, depthOf } from './mesh.js';
import { groundHeight } from './valley.js';

function newell(v) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < v.length; i++) {
    const a = v[i], b = v[(i + 1) % v.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

function centreOf(v) {
  const c = [0, 0, 0];
  for (const p of v) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
  return [c[0] / v.length, c[1] / v.length, c[2] / v.length];
}

function addSolid(faces, quads, col, shadow = true) {
  const all = quads.flat();
  const mid = centreOf(all);
  for (const v of quads) {
    let n = newell(v);
    const c = centreOf(v);
    if (n[0] * (c[0] - mid[0]) + n[1] * (c[1] - mid[1]) + n[2] * (c[2] - mid[2]) < 0) n = [-n[0], -n[1], -n[2]];
    faces.push({ v, n, col, two: false, shadow });
  }
}

// A box whose back face (z0) and front face (z1) are rectangles of different size: x half widths
// and y bottom/top at each end.
function frustum(faces, z0, w0, b0, t0, z1, w1, b1, t1, col, shadow = true) {
  const A = [[-w0, b0, z0], [w0, b0, z0], [w0, t0, z0], [-w0, t0, z0]];
  const B = [[-w1, b1, z1], [w1, b1, z1], [w1, t1, z1], [-w1, t1, z1]];
  addSolid(faces, [
    A, B,
    [A[0], A[1], B[1], B[0]], [A[3], A[2], B[2], B[3]],
    [A[0], A[3], B[3], B[0]], [A[1], A[2], B[2], B[1]],
  ], col, shadow);
}

function box(faces, x0, x1, y0, y1, z0, z1, col, shadow = true) {
  const p = (x, y, z) => [x, y, z];
  addSolid(faces, [
    [p(x0, y0, z0), p(x1, y0, z0), p(x1, y1, z0), p(x0, y1, z0)],
    [p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)],
    [p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1)],
    [p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1)],
    [p(x0, y0, z0), p(x0, y1, z0), p(x0, y1, z1), p(x0, y0, z1)],
    [p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1)],
  ], col, shadow);
}

function plate(faces, v, col, alpha = 1, shadow = true) {
  faces.push({ v, n: newell(v), col, two: true, alpha, shadow });
}

function wheel(faces, cx, cy, cz, r, w, col) {
  const quads = [];
  const ring = (x) => Array.from({ length: 8 }, (_, k) => [x, cy + Math.cos((k / 8) * Math.PI * 2) * r, cz + Math.sin((k / 8) * Math.PI * 2) * r]);
  const L = ring(cx - w / 2), R = ring(cx + w / 2);
  for (let k = 0; k < 8; k++) quads.push([L[k], L[(k + 1) % 8], R[(k + 1) % 8], R[k]]);
  quads.push(L, R);
  addSolid(faces, quads, col);
}

function strut(faces, a, b, col) {
  const d = 0.06;
  plate(faces, [[a[0], a[1], a[2] - d], [a[0], a[1], a[2] + d], [b[0], b[1], b[2] + d], [b[0], b[1], b[2] - d]], col);
}

export function buildAircraftMesh(spec) {
  const c = spec.colors;
  const body = hexRgb(c.body), trim = hexRgb(c.trim), dark = hexRgb(c.dark), hop = hexRgb(c.hopper);
  const glass = [58, 86, 104], steel = [196, 200, 204], tyre = [30, 31, 34];
  const f = [];
  frustum(f, -6.0, 0.16, 0.05, 0.55, -1.4, 0.6, -0.72, 0.78, body);
  box(f, -0.62, 0.62, -0.75, 0.78, -1.4, 3.0, body);
  const stripe = hexRgb(c.stripe ?? c.trim);
  box(f, -0.63, 0.63, -0.3, -0.12, -5.0, 3.0, stripe, false);
  frustum(f, 3.0, 0.62, -0.7, 0.72, 4.6, 0.5, -0.55, 0.56, dark);
  frustum(f, 4.6, 0.22, -0.2, 0.22, 5.15, 0.04, -0.03, 0.03, trim);
  box(f, -0.56, 0.56, 0.78, 1.28, 0.45, 2.95, hop);
  box(f, -0.3, 0.3, 1.28, 1.38, 1.2, 2.2, trim, false);
  frustum(f, -1.5, 0.5, 0.78, 1.62, 0.45, 0.5, 0.78, 1.42, glass);
  box(f, -7.6, 7.6, -0.64, -0.46, -0.92, 1.18, body);
  box(f, -7.7, -6.2, -0.63, -0.45, -0.9, 1.16, trim);
  box(f, 6.2, 7.7, -0.63, -0.45, -0.9, 1.16, trim);
  box(f, -6.2, -5.7, -0.63, -0.45, -0.9, 1.16, stripe);
  box(f, 5.7, 6.2, -0.63, -0.45, -0.9, 1.16, stripe);
  box(f, -2.7, 2.7, 0.22, 0.34, -6.3, -5.25, body);
  plate(f, [[0, 0.5, -4.7], [0, 2.15, -5.75], [0, 2.15, -6.35], [0, 0.45, -6.3]], body);
  plate(f, [[0.01, 1.85, -5.6], [0.01, 2.15, -5.75], [0.01, 2.15, -6.35], [0.01, 1.85, -6.33]], trim);
  for (const s of [-1, 1]) {
    strut(f, [s * 3.5, -0.46, 0.15], [s * 0.6, 0.72, 0.25], steel);
    strut(f, [s * 0.45, -0.75, 1.6], [s * 1.55, -1.08, 1.7], dark);
    wheel(f, s * 1.62, -1.08, 1.7, 0.42, 0.38, tyre);
    for (let x = 1.2; x <= 6.4; x += 1.3) strut(f, [s * x, -0.64, -0.6], [s * x, -0.95, -1.0], steel);
  }
  box(f, -0.08, 0.08, -0.5, 0.2, -5.95, -5.8, dark);
  box(f, -6.5, 6.5, -1.0, -0.9, -1.06, -0.96, steel);
  for (let x = -6.2; x <= 6.21; x += 0.83) plate(f, [[x - 0.06, -1.0, -1.01], [x + 0.06, -1.0, -1.01], [x + 0.06, -1.16, -1.01], [x - 0.06, -1.16, -1.01]], dark, 1, false);
  const disc = [];
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * Math.PI * 2;
    disc.push([Math.cos(a) * 1.45, Math.sin(a) * 1.45, 4.85]);
  }
  plate(f, disc, [40, 42, 46], 0.2, false);
  return f;
}

// Local to world: bank, then pitch, then heading.
function rotator(ac) {
  const cf = Math.cos(ac.phi), sf = Math.sin(ac.phi);
  const ct = Math.cos(ac.theta), st = Math.sin(ac.theta);
  const cp = Math.cos(ac.psi), sp = Math.sin(ac.psi);
  return (v) => {
    const x1 = v[0] * cf + v[1] * sf, y1 = -v[0] * sf + v[1] * cf, z1 = v[2];
    const y2 = y1 * ct + z1 * st, z2 = -y1 * st + z1 * ct;
    return [x1 * cp + z2 * sp, y2, -x1 * sp + z2 * cp];
  };
}

export function placeAircraft(mesh, ac) {
  const R = rotator(ac);
  return mesh.map((fc) => {
    const v = fc.v.map((p) => { const r = R(p); return [r[0] + ac.x, r[1] + ac.y, r[2] + ac.z]; });
    return { ...fc, w: v, wn: R(fc.n) };
  });
}

// The shadow: every face dropped along the sun onto the ground, filled once.
export function drawShadow(ctx, cam, placed, ac) {
  const g = groundHeight(ac.x, ac.z) + 0.1;
  const path = new Path2D();
  let any = false;
  for (const fc of placed) {
    if (!fc.shadow) continue;
    let first = true;
    for (const p of fc.w) {
      const t = (p[1] - g) / SUN[1];
      const c = toCam(cam, p[0] - SUN[0] * t, g, p[2] - SUN[2] * t);
      if (c[2] < cam.near) { first = null; break; }
      const sx = cam.ox + (cam.f * c[0]) / c[2], sy = cam.oy - (cam.f * c[1]) / c[2];
      if (first) { path.moveTo(sx, sy); first = false; } else path.lineTo(sx, sy);
    }
    if (first === false) { path.closePath(); any = true; }
  }
  if (!any) return;
  const height = Math.max(0, ac.y - g);
  ctx.fillStyle = `rgba(22,30,14,${Math.max(0.12, 0.42 - height * 0.006)})`;
  ctx.fill(path, 'nonzero');
}

// The aircraft as one item in the depth list, its faces sorted among themselves.
export function aircraftItem(list, cam, mesh, ac, extra = {}) {
  const placed = placeAircraft(mesh, ac);
  const depth = depthOf(cam, ac.x, ac.y, ac.z);
  const bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  pushItem(list, depth, (ctx) => {
    const faces = [];
    for (const fc of placed) {
      const cam3 = fc.w.map((p) => toCam(cam, p[0], p[1], p[2]));
      if (cam3.some((p) => p[2] < cam.near)) continue;
      const cx = fc.w.reduce((a, p) => a + p[0], 0) / fc.w.length;
      const cy = fc.w.reduce((a, p) => a + p[1], 0) / fc.w.length;
      const cz = fc.w.reduce((a, p) => a + p[2], 0) / fc.w.length;
      const facing = (cam.x - cx) * fc.wn[0] + (cam.y - cy) * fc.wn[1] + (cam.z - cz) * fc.wn[2];
      if (!fc.two && facing <= 0) continue;
      const d = cam3.reduce((a, p) => a + p[2], 0) / cam3.length;
      faces.push({ fc, cam3, d, facing });
    }
    faces.sort((a, b) => b.d - a.d);
    for (const { fc, cam3, facing } of faces) {
      const n = facing < 0 ? [-fc.wn[0], -fc.wn[1], -fc.wn[2]] : fc.wn;
      const lit = 0.5 + 0.62 * Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) + 0.08 * Math.max(0, n[1]);
      ctx.beginPath();
      for (let i = 0; i < cam3.length; i++) {
        const p = cam3[i];
        const sx = cam.ox + (cam.f * p[0]) / p[2], sy = cam.oy - (cam.f * p[1]) / p[2];
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        if (fc.alpha === undefined || fc.alpha >= 1) {
          if (sx < bounds.minX) bounds.minX = sx; if (sx > bounds.maxX) bounds.maxX = sx;
          if (sy < bounds.minY) bounds.minY = sy; if (sy > bounds.maxY) bounds.maxY = sy;
        }
      }
      ctx.closePath();
      ctx.fillStyle = rgb(shade(fc.col, lit), fc.alpha ?? 1);
      ctx.fill();
      if ((fc.alpha ?? 1) >= 1) { ctx.strokeStyle = rgb(shade(fc.col, lit * 0.45)); ctx.lineWidth = 0.9; ctx.stroke(); }
    }
    if (extra.onBounds) extra.onBounds(bounds);
  });
  return placed;
}

// The valley in 3D: sky, far ranges, the hill-and-meadow ground grid, the neighbours' striped fields,
// the river, ditches, roads and strip, the job field with its crop rows and the coverage laid on it,
// then the standing things - windbreak, orchard, farm, village, poles, wires and tower - depth sorted
// with the aircraft and its spray. Flat shading, haze with distance, nothing loaded from outside.

import { STRIP } from './fields.js';
import { NEIGHBOURS, DITCHES, ROADS, FARM, VILLAGE, LOOSE_TREES, CROPS, riverX, RIVER_HALF, groundHeight } from './valley.js';
import { wireHeight } from './hazards.js';
import { CELL } from './coverage.js';
import { makeRng, noise2 } from './random.js';
import {
  SUN, screenPoly, fillScreen, drawPoly, drawLine3, hexRgb, rgb, mix, shade, hazed, toCam, depthOf, projectPoint, pushItem,
} from './mesh.js';

export const LIGHT = {
  skyTop: [92, 146, 204],
  skyLow: [206, 224, 232],
  haze: [200, 214, 218],
  hazeDist: 2400,
  sunGlow: 'rgba(255,240,200,0.35)',
};

const GRID = 120;
const GRID_HALF = 3600;
const MEADOW = [112, 148, 66];

function buildGround() {
  const n = (GRID_HALF * 2) / GRID;
  const h = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) h[j * (n + 1) + i] = groundHeight(-GRID_HALF + i * GRID, -GRID_HALF + j * GRID);
  const cells = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x0 = -GRID_HALF + i * GRID, z0 = -GRID_HALF + j * GRID;
      const a = h[j * (n + 1) + i], b = h[j * (n + 1) + i + 1], c = h[(j + 1) * (n + 1) + i + 1], d = h[(j + 1) * (n + 1) + i];
      // Normal from the two diagonals, for flat shading of the hills.
      const ux = GRID, uy = c - a, uz = GRID;
      const vx = -GRID, vy = d - b, vz = GRID;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const l = Math.hypot(nx, ny, nz);
      const lit = 0.72 + 0.4 * Math.max(0, (nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) / l);
      const high = Math.max(a, b, c, d);
      const v = noise2(x0 / 300, z0 / 300, 91) * 0.08 + noise2(x0 / 90, z0 / 90, 92) * 0.04;
      let base = MEADOW;
      if (high > 60) base = mix(MEADOW, [96, 116, 70], Math.min(1, (high - 60) / 140));
      if (high > 170) base = mix([96, 116, 70], [128, 122, 96], Math.min(1, (high - 170) / 120));
      const col = shade(base, lit * (1 + v));
      cells.push({ pts: [x0, a, z0, x0 + GRID, b, z0, x0 + GRID, c, z0 + GRID, x0, d, z0 + GRID], cx: x0 + GRID / 2, cz: z0 + GRID / 2, cy: (a + b + c + d) / 4, col });
    }
  }
  return cells;
}

function buildRanges() {
  const rng = makeRng(808);
  const out = [];
  const n = 90;
  let prev = null;
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI * 2;
    const h = 380 + 420 * Math.abs(noise2(Math.cos(a) * 3, Math.sin(a) * 3, 17)) + 140 * rng();
    const p = { a, h };
    if (prev) out.push([prev, p]);
    prev = p;
  }
  return out;
}

function buildRiver() {
  const segs = [];
  for (let z = -GRID_HALF; z < GRID_HALF; z += 40) {
    const z1 = z + 40;
    const x0 = riverX(z), x1 = riverX(z1);
    segs.push([x0 - RIVER_HALF, z, x0 + RIVER_HALF, z, x1 + RIVER_HALF, z1, x1 - RIVER_HALF, z1]);
  }
  return segs;
}

function buildOrchard(field) {
  const o = field.orchard;
  const trees = [];
  if (!o) return trees;
  const rng = makeRng(311);
  for (let x = o.x0 + 5; x < o.x1; x += 9) for (let z = o.z0 + 5; z < o.z1; z += 9) trees.push({ x: x + rng() - 0.5, z: z + rng() - 0.5, h: 4.5 + rng() * 1.5, r: 2.6 + rng() * 0.6, fruit: true });
  return trees;
}

export function createWorld(field, hazards) {
  return {
    field,
    hazards,
    ground: buildGround(),
    ranges: buildRanges(),
    river: buildRiver(),
    orchard: buildOrchard(field),
    neighbours: NEIGHBOURS.map((f) => ({ ...f, c: hexRgb(CROPS[f.crop].base), r: hexRgb(CROPS[f.crop].row) })),
    fieldBase: hexRgb(field.colors.base),
    fieldRow: hexRgb(field.colors.row),
    fieldWet: hexRgb(field.colors.wet),
  };
}

function flatQuad(x0, z0, x1, z1, y = 0) {
  return [x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1];
}

function camDist(cam, x, z) {
  return Math.hypot(x - cam.x, z - cam.z);
}

function inView(cam, x, z, margin) {
  const dx = x - cam.x, dz = z - cam.z;
  const zf = dx * cam.sy + dz * cam.cy;
  if (zf < -margin) return false;
  const xr = dx * cam.cy - dz * cam.sy;
  return Math.abs(xr) < Math.max(0, zf) * 0.85 + margin;
}

function drawSky(ctx, cam, noSky) {
  const horizon = cam.oy + cam.f * Math.tan(cam.pitch);
  if (noSky) { ctx.fillStyle = '#ff00ff'; ctx.fillRect(0, 0, cam.W, cam.H); return horizon; }
  const g = ctx.createLinearGradient(0, Math.min(0, horizon - 500), 0, Math.max(horizon, 1));
  g.addColorStop(0, rgb(LIGHT.skyTop));
  g.addColorStop(1, rgb(LIGHT.skyLow));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cam.W, cam.H);
  // A few long clouds, fixed to the heading so they turn with the view.
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#f4f7f8';
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9 + 0.4;
    const rel = Math.atan2(Math.sin(a - cam.yaw), Math.cos(a - cam.yaw));
    const sx = cam.ox + Math.tan(rel) * cam.f;
    if (Math.abs(rel) > 1.2) continue;
    const sy = horizon - 40 - (k % 3) * 34;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 150 + (k % 4) * 40, 12 + (k % 2) * 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return horizon;
}

function drawRanges(ctx, cam, world) {
  for (const [a, b] of world.ranges) {
    const R = 5200;
    const pts = [
      cam.x + Math.sin(a.a) * R * 0.9, 0, cam.z + Math.cos(a.a) * R * 0.9,
      cam.x + Math.sin(b.a) * R * 0.9, 0, cam.z + Math.cos(b.a) * R * 0.9,
      cam.x + Math.sin(b.a) * R, b.h, cam.z + Math.cos(b.a) * R,
      cam.x + Math.sin(a.a) * R, a.h, cam.z + Math.cos(a.a) * R,
    ];
    const tone = 0.9 + 0.1 * Math.sin(a.a * 3);
    drawPoly(ctx, cam, pts, rgb(mix(shade([110, 136, 150], tone), LIGHT.haze, 0.55)));
  }
}

function drawGround(ctx, cam, world) {
  const vis = [];
  for (const c of world.ground) {
    if (!inView(cam, c.cx, c.cz, 260)) continue;
    const d = camDist(cam, c.cx, c.cz);
    if (d > 5200) continue;
    vis.push({ c, d });
  }
  vis.sort((a, b) => b.d - a.d);
  for (const { c, d } of vis) {
    const s = screenPoly(cam, c.pts);
    if (!s) continue;
    const col = rgb(hazed(c.col, d, LIGHT));
    fillScreen(ctx, s, col);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function stripes(ctx, cam, f, d, rowCol) {
  const col = rgb(hazed(rowCol, d, LIGHT));
  const w = f.rowW;
  if (f.alongX) {
    for (let z = f.z0; z < f.z1 - w / 2; z += w * 2) drawPoly(ctx, cam, flatQuad(f.x0, z, f.x1, Math.min(f.z1, z + w), 0.02), col);
  } else {
    for (let x = f.x0; x < f.x1 - w / 2; x += w * 2) drawPoly(ctx, cam, flatQuad(x, f.z0, Math.min(f.x1, x + w), f.z1, 0.02), col);
  }
}

function drawFlatThings(ctx, cam, world) {
  // Neighbours' fields, far first.
  const list = world.neighbours.map((f) => ({ f, d: camDist(cam, (f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2) })).sort((a, b) => b.d - a.d);
  for (const { f, d } of list) {
    if (!inView(cam, (f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2, 300)) continue;
    drawPoly(ctx, cam, flatQuad(f.x0, f.z0, f.x1, f.z1, 0.01), rgb(hazed(f.c, d, LIGHT)));
    if (d < 1700) stripes(ctx, cam, f, d, f.r);
  }
  // River, ditches, roads.
  for (const seg of world.river) {
    const cz = (seg[1] + seg[5]) / 2, cx = (seg[0] + seg[4]) / 2;
    if (!inView(cam, cx, cz, 120)) continue;
    const d = camDist(cam, cx, cz);
    const y = Math.max(0, groundHeight(cx, cz)) + 0.03;
    const pts = [seg[0], y, seg[1], seg[2], y, seg[3], seg[4], y, seg[5], seg[6], y, seg[7]];
    const sparkle = 0.95 + 0.1 * Math.sin(cz * 0.05);
    drawPoly(ctx, cam, pts, rgb(hazed(shade([86, 138, 168], sparkle), d, LIGHT)));
  }
  for (const r of DITCHES) drawPoly(ctx, cam, flatQuad(r.x0, r.z0, r.x1, r.z1, 0.03), rgb(hazed([150, 196, 214], camDist(cam, (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2), LIGHT)));
  for (const r of ROADS) drawPoly(ctx, cam, flatQuad(r.x0, r.z0, r.x1, r.z1, 0.03), rgb(hazed([176, 150, 112], camDist(cam, (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2), LIGHT)));
  // The dirt strip, its threshold bars and edge markers.
  const sx0 = STRIP.x - STRIP.width / 2, sx1 = STRIP.x + STRIP.width / 2;
  drawPoly(ctx, cam, flatQuad(sx0 - 3, STRIP.z0 - 6, sx1 + 3, STRIP.z1 + 6, 0.035), rgb(hazed([150, 128, 92], camDist(cam, STRIP.x, 0), LIGHT)));
  drawPoly(ctx, cam, flatQuad(sx0, STRIP.z0, sx1, STRIP.z1, 0.04), rgb(hazed([184, 154, 108], camDist(cam, STRIP.x, 0), LIGHT)));
  for (const z of [STRIP.threshold - 6, -STRIP.threshold + 2]) {
    for (let k = 0; k < 4; k++) {
      const x = sx0 + 2 + k * 4.6;
      drawPoly(ctx, cam, flatQuad(x, z, x + 2.2, z + 4, 0.05), '#f1ede2');
    }
  }
  for (let z = STRIP.z0; z <= STRIP.z1; z += 40) {
    drawPoly(ctx, cam, flatQuad(sx0 - 1.2, z, sx0 - 0.2, z + 2, 0.06), '#f6f2ea');
    drawPoly(ctx, cam, flatQuad(sx1 + 0.2, z, sx1 + 1.2, z + 2, 0.06), '#f6f2ea');
  }
  // Load pad beside the threshold.
  drawPoly(ctx, cam, flatQuad(STRIP.pad.x - 10, STRIP.pad.z - 14, STRIP.pad.x + 12, STRIP.pad.z + 14, 0.045), rgb(hazed([158, 158, 150], camDist(cam, STRIP.pad.x, STRIP.pad.z), LIGHT)));
}

function drawJobField(ctx, cam, world, cov, debrief) {
  const f = world.field;
  const d = camDist(cam, (f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2);
  drawPoly(ctx, cam, flatQuad(f.x0, f.z0, f.x1, f.z1, 0.05), rgb(hazed(world.fieldBase, d, LIGHT)));
  const rowCol = rgb(hazed(world.fieldRow, d, LIGHT));
  for (let x = f.x0 + 2; x < f.x1 - 1; x += 4) drawPoly(ctx, cam, flatQuad(x, f.z0, x + 1.6, f.z1, 0.06), rowCol);
  // Wind waves across the crop: the bands that pass under the wheels.
  const wave = rgb(hazed(shade(world.fieldBase, 0.93), d, LIGHT));
  for (let z = f.z0 + 6; z < f.z1; z += 14) drawPoly(ctx, cam, flatQuad(f.x0, z, f.x1, z + 3, 0.065), wave);
  if (f.orchard) {
    const o = f.orchard;
    drawPoly(ctx, cam, flatQuad(o.x0, o.z0, o.x1, o.z1, 0.05), rgb(hazed([88, 122, 58], camDist(cam, (o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2), LIGHT)));
  }
  if (f.ditch) drawPoly(ctx, cam, flatQuad(f.ditch.x0, f.ditch.z0, f.ditch.x1, f.ditch.z1, 0.07), rgb(hazed([140, 196, 220], d, LIGHT)));
  if (cov) drawCoverage(ctx, cam, world, cov, debrief, d);
}

// The coverage laid so far, in blocks of 6 x 10 m merged into runs along each column.
function drawCoverage(ctx, cam, world, cov, debrief, d) {
  const f = world.field;
  const bi = 3, bj = 5;
  const wet = rgb(hazed(world.fieldWet, d, LIGHT), debrief ? 0.95 : 0.8);
  const miss = 'rgba(214,64,52,0.75)';
  const heavy = 'rgba(120,70,170,0.7)';
  for (let i = 0; i < cov.nx; i += bi) {
    let runStart = -1, runKind = 0;
    for (let j = 0; j <= cov.nz; j += bj) {
      let kind = 0;
      if (j < cov.nz) {
        let sum = 0, n = 0, tgt = 0;
        for (let jj = j; jj < Math.min(cov.nz, j + bj); jj++) {
          for (let ii = i; ii < Math.min(cov.nx, i + bi); ii++) {
            const k = jj * cov.nx + ii;
            sum += cov.dose[k];
            n++;
            tgt += cov.target[k];
          }
        }
        const ratio = sum / n / cov.want;
        if (ratio >= 0.7) kind = debrief && ratio > 2.2 ? 3 : 1;
        else if (debrief && tgt > n / 2) kind = 2;
      }
      if (kind !== runKind) {
        if (runKind) {
          const x0 = f.x0 + i * CELL, x1 = f.x0 + Math.min(cov.nx, i + bi) * CELL;
          const z0 = f.z0 + runStart * CELL, z1 = f.z0 + j * CELL;
          drawPoly(ctx, cam, flatQuad(x0, z0, x1, z1, 0.08), runKind === 1 ? wet : runKind === 2 ? miss : heavy);
        }
        runKind = kind;
        runStart = j;
      }
    }
  }
}

// ---- standing things -------------------------------------------------------------

function treeItem(list, cam, t, fruit) {
  const y0 = groundHeight(t.x, t.z);
  const depth = depthOf(cam, t.x, y0 + t.h * 0.5, t.z);
  if (depth < 1 || depth > 4200) return;
  pushItem(list, depth, (ctx) => {
    const base = projectPoint(cam, t.x, y0, t.z);
    const top = projectPoint(cam, t.x, y0 + t.h, t.z);
    if (!base || !top) return;
    const r = (cam.f * t.r) / base[2];
    if (r < 0.4) return;
    const dist = Math.hypot(t.x - cam.x, t.z - cam.z);
    const leaf = hazed(fruit ? [70, 116, 52] : [52, 98, 50], dist, LIGHT);
    const crownY = top[1] + r * 0.9;
    const crownH = Math.max(r, (base[1] - top[1]) * 0.42);
    ctx.fillStyle = 'rgba(30,44,20,0.32)';
    ctx.beginPath();
    ctx.ellipse(base[0] + r * 0.9, base[1] + r * 0.12, r * 1.25, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgb(hazed([84, 62, 44], dist, LIGHT));
    ctx.lineWidth = Math.max(1, r * 0.2);
    ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(base[0], crownY); ctx.stroke();
    ctx.fillStyle = rgb(shade(leaf, 0.8));
    ctx.beginPath(); ctx.ellipse(base[0], crownY, r, crownH, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rgb(shade(leaf, 1.18));
    ctx.beginPath(); ctx.ellipse(base[0] - r * 0.28, crownY - crownH * 0.22, r * 0.62, crownH * 0.62, 0, 0, Math.PI * 2); ctx.fill();
  });
}

function boxFaces(b) {
  const { x, z, w, d, h } = b;
  const y = groundHeight(x, z);
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  const ridge = y + h + Math.min(w, d) * 0.45;
  const wall = hexRgb(b.wall), roof = hexRgb(b.roof);
  return [
    { pts: [x0, y, z0, x1, y, z0, x1, y + h, z0, x0, y + h, z0], n: [0, 0, -1], col: wall },
    { pts: [x1, y, z1, x0, y, z1, x0, y + h, z1, x1, y + h, z1], n: [0, 0, 1], col: wall },
    { pts: [x0, y, z1, x0, y, z0, x0, y + h, z0, x0, ridge, z, x0, y + h, z1], n: [-1, 0, 0], col: wall },
    { pts: [x1, y, z0, x1, y, z1, x1, y + h, z1, x1, ridge, z, x1, y + h, z0], n: [1, 0, 0], col: wall },
    { pts: [x0, y + h, z0, x1, y + h, z0, x1, ridge, z, x0, ridge, z], n: [0, 0.7, -0.7], col: roof },
    { pts: [x1, y + h, z1, x0, y + h, z1, x0, ridge, z, x1, ridge, z], n: [0, 0.7, 0.7], col: roof },
  ];
}

function buildingItem(list, cam, b) {
  const depth = depthOf(cam, b.x, 3, b.z);
  if (depth < 1 || depth > 4500) return;
  const faces = boxFaces(b);
  pushItem(list, depth, (ctx) => {
    const dist = Math.hypot(b.x - cam.x, b.z - cam.z);
    for (const fc of faces) {
      const cx = fc.pts[0], cz = fc.pts[2];
      const view = (cam.x - cx) * fc.n[0] + (cam.y - fc.pts[1]) * fc.n[1] + (cam.z - cz) * fc.n[2];
      if (view <= 0) continue;
      const lit = 0.62 + 0.5 * Math.max(0, fc.n[0] * SUN[0] + fc.n[1] * SUN[1] + fc.n[2] * SUN[2]);
      drawPoly(ctx, cam, fc.pts, rgb(hazed(shade(fc.col, lit), dist, LIGHT)));
    }
  });
}

function poleItems(list, cam, hz) {
  for (const p of hz.poles) {
    const depth = depthOf(cam, p.x, p.h / 2, p.z);
    if (depth < 1 || depth > 4000) continue;
    pushItem(list, depth, (ctx) => {
      const y = groundHeight(p.x, p.z);
      const near = Math.max(1, depth);
      drawLine3(ctx, cam, [p.x, y, p.z], [p.x, y + p.h, p.z], '#5a4632', Math.max(1, (cam.f * 0.3) / near));
      drawLine3(ctx, cam, [p.x - 1.4, y + p.h - 0.5, p.z], [p.x + 1.4, y + p.h - 0.5, p.z], '#4b3a2a', Math.max(1, (cam.f * 0.16) / near));
    });
  }
  for (const s of hz.spans) {
    const N = 12;
    for (let k = 0; k < N; k++) {
      const u0 = k / N, u1 = (k + 1) / N;
      const a = [s.ax + (s.bx - s.ax) * u0, wireHeight(s, u0), s.az + (s.bz - s.az) * u0];
      const b = [s.ax + (s.bx - s.ax) * u1, wireHeight(s, u1), s.az + (s.bz - s.az) * u1];
      const depth = depthOf(cam, (a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2);
      if (depth < 0.7 || depth > 3000) continue;
      pushItem(list, depth, (ctx) => {
        const w = Math.max(1, Math.min(3, (cam.f * 0.06) / depth));
        drawLine3(ctx, cam, a, b, 'rgba(34,34,38,0.9)', w);
        drawLine3(ctx, cam, [a[0], a[1] - 0.45, a[2]], [b[0], b[1] - 0.45, b[2]], 'rgba(34,34,38,0.75)', w);
      });
    }
  }
  for (const t of hz.towers) {
    const depth = depthOf(cam, t.x, t.h / 2, t.z);
    if (depth < 1 || depth > 4000) continue;
    pushItem(list, depth, (ctx) => {
      const y = groundHeight(t.x, t.z);
      const lw = Math.max(1, (cam.f * 0.25) / depth);
      for (const [dx, dz] of [[-2.5, -2.5], [2.5, -2.5], [2.5, 2.5], [-2.5, 2.5]]) drawLine3(ctx, cam, [t.x + dx * 1.3, y, t.z + dz * 1.3], [t.x + dx * 0.6, y + t.h - 4, t.z + dz * 0.6], '#6e6a62', lw);
      buildingItemDraw(ctx, cam, { x: t.x, z: t.z, w: 5, d: 5, h: 0, wall: '#8d8f88', roof: '#9aa0a0' }, y + t.h - 4.5, 4.5);
    });
  }
}

function buildingItemDraw(ctx, cam, b, yBase, h) {
  const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2;
  const sides = [
    { pts: [x0, yBase, z0, x1, yBase, z0, x1, yBase + h, z0, x0, yBase + h, z0], n: [0, 0, -1] },
    { pts: [x1, yBase, z0, x1, yBase, z1, x1, yBase + h, z1, x1, yBase + h, z0], n: [1, 0, 0] },
    { pts: [x1, yBase, z1, x0, yBase, z1, x0, yBase + h, z1, x1, yBase + h, z1], n: [0, 0, 1] },
    { pts: [x0, yBase, z1, x0, yBase, z0, x0, yBase + h, z0, x0, yBase + h, z1], n: [-1, 0, 0] },
    { pts: [x0, yBase + h, z0, x1, yBase + h, z0, x1, yBase + h, z1, x0, yBase + h, z1], n: [0, 1, 0] },
  ];
  for (const s of sides) {
    const view = (cam.x - s.pts[0]) * s.n[0] + (cam.y - s.pts[1]) * s.n[1] + (cam.z - s.pts[2]) * s.n[2];
    if (view <= 0) continue;
    const lit = 0.6 + 0.5 * Math.max(0, s.n[0] * SUN[0] + s.n[1] * SUN[1] + s.n[2] * SUN[2]);
    drawPoly(ctx, cam, s.pts, rgb(shade([196, 200, 196], lit)));
  }
}

function windsockItem(list, cam, windNow) {
  const x = STRIP.x + STRIP.width / 2 + 8, z = STRIP.threshold + 30;
  const depth = depthOf(cam, x, 4, z);
  if (depth < 1 || depth > 2500) return;
  pushItem(list, depth, (ctx) => {
    drawLine3(ctx, cam, [x, 0, z], [x, 6, z], '#d8d8d0', Math.max(1, (cam.f * 0.12) / depth));
    const sp = Math.hypot(windNow.x, windNow.z);
    const ux = sp > 0.2 ? windNow.x / sp : 0.3, uz = sp > 0.2 ? windNow.z / sp : 0.95;
    const len = 1.2 + Math.min(1, sp / 7) * 2.4;
    const droop = 1.4 - Math.min(1, sp / 7) * 1.2;
    drawPoly(ctx, cam, [x, 6.3, z, x, 5.5, z, x + ux * len, 6 - droop, z + uz * len], '#f06a28');
  });
}

// The cue ahead: the line's target ring at the field edge and a chain of markers along the route.
function cueItems(list, cam, s) {
  const path = s.path;
  if (!path || s.phase === 'done') return;
  const pts = path.points;
  const start = s.pathIndex;
  const tgtFor = s.cueTarget;
  for (let k = start + 6; k < Math.min(pts.length, start + 130); k += 6) {
    const p = pts[k];
    const h = tgtFor ? tgtFor(k) : 3;
    const y = groundHeight(p.x, p.z) + h + 1.5;
    const depth = depthOf(cam, p.x, y, p.z);
    if (depth < 2 || depth > 1800) continue;
    pushItem(list, depth, (ctx) => {
      const sp = projectPoint(cam, p.x, y, p.z);
      if (!sp) return;
      const r = Math.max(1.5, (cam.f * 0.5) / sp[2]);
      ctx.fillStyle = p.onLine || p.final ? 'rgba(255,214,64,0.9)' : 'rgba(120,230,255,0.85)';
      ctx.beginPath(); ctx.arc(sp[0], sp[1], r, 0, Math.PI * 2); ctx.fill();
    });
  }
  if (path.kind === 'turn') {
    const line = path.flown;
    const z = line.entryZ;
    const cy = s.bandH + 1.5;
    const depth = depthOf(cam, line.x, cy, z);
    if (depth > 2 && depth < 2500) {
      pushItem(list, depth, (ctx) => {
        const R = 9;
        const ring = [];
        for (let k = 0; k <= 24; k++) {
          const a = (k / 24) * Math.PI * 2;
          ring.push([line.x + Math.cos(a) * R, Math.max(0.5, cy + Math.sin(a) * R * 0.6), z]);
        }
        for (let k = 0; k < 24; k++) drawLine3(ctx, cam, ring[k], ring[k + 1], 'rgba(255,170,40,0.95)', Math.max(2, (cam.f * 0.5) / depth));
      });
    }
  }
}

// The spray: droplets or seed in flight, and a soft mist sheet trailing from the boom.
function sprayItems(list, cam, s) {
  const seedFan = s.kind.fan === 'seed';
  for (const p of s.spray.particles) {
    const depth = depthOf(cam, p.x, p.y, p.z);
    if (depth < 1 || depth > 900) continue;
    pushItem(list, depth, (ctx) => {
      const sp = projectPoint(cam, p.x, p.y, p.z);
      if (!sp) return;
      const life = p.landed < 0 ? 1 : Math.max(0, 1 - (p.age - p.landed) / (seedFan ? 0.5 : 0.9));
      const r = Math.max(seedFan ? 1 : 1.6, (cam.f * p.size) / sp[2]);
      ctx.fillStyle = seedFan ? `rgba(122,92,46,${0.85 * life})` : `rgba(240,248,255,${0.2 * life})`;
      ctx.beginPath(); ctx.arc(sp[0], sp[1], r, 0, Math.PI * 2); ctx.fill();
    });
  }
  const ac = s.ac;
  if (s.hopper.lastOut > 0 && !ac.onGround && ac.agl < 25) {
    const rx = Math.cos(ac.psi), rz = -Math.sin(ac.psi);
    const fx = Math.sin(ac.psi), fz = Math.cos(ac.psi);
    const w = s.windNow;
    const fall = (ac.agl + 1) / s.kind.settle;
    const back = Math.max(10, Math.hypot(ac.gx, ac.gz) * fall * 0.65);
    const half = 6.4, spread = 9 + ac.agl * 1.2;
    const by = ac.y - 1.25;
    const gx = ac.x - fx * back + w.x * fall * s.kind.drift, gz = ac.z - fz * back + w.z * fall * s.kind.drift;
    const gy = groundHeight(gx, gz) + 0.2;
    const sheet = [
      ac.x - rx * half - fx * 1.2, by, ac.z - rz * half - fz * 1.2,
      ac.x + rx * half - fx * 1.2, by, ac.z + rz * half - fz * 1.2,
      gx + rx * spread, gy, gz + rz * spread,
      gx - rx * spread, gy, gz - rz * spread,
    ];
    const depth = depthOf(cam, (ac.x + gx) / 2, (by + gy) / 2, (ac.z + gz) / 2);
    pushItem(list, depth, (ctx) => {
      const scr = screenPoly(cam, sheet);
      if (!scr) return;
      const g = ctx.createLinearGradient(scr[0], scr[1], scr[4], scr[5]);
      g.addColorStop(0, seedFan ? 'rgba(150,120,70,0.26)' : 'rgba(246,250,255,0.34)');
      g.addColorStop(1, seedFan ? 'rgba(150,120,70,0.02)' : 'rgba(246,250,255,0.02)');
      fillScreen(ctx, scr, g);
    });
  }
}

// Everything but the aircraft, which the caller adds to the same list.
export function drawWorld(ctx, cam, world, view, list) {
  const horizon = drawSky(ctx, cam, view.noSky);
  drawRanges(ctx, cam, world);
  drawGround(ctx, cam, world);
  drawFlatThings(ctx, cam, world);
  drawJobField(ctx, cam, world, view.cov, view.mode === 'debrief');
  for (const t of world.hazards.trees) treeItem(list, cam, t, false);
  for (const t of LOOSE_TREES) treeItem(list, cam, t, false);
  for (const t of world.orchard) treeItem(list, cam, t, true);
  for (const b of Object.values(FARM)) buildingItem(list, cam, b);
  for (const b of VILLAGE) buildingItem(list, cam, b);
  poleItems(list, cam, world.hazards);
  windsockItem(list, cam, view.windNow ?? { x: 0, z: 0 });
  if (view.sortie && view.mode === 'fly') {
    cueItems(list, cam, view.sortie);
    sprayItems(list, cam, view.sortie);
  }
  return horizon;
}

export { toCam };

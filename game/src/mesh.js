// The 3D pipeline under every picture: a camera that turns world points into screen points, a near
// plane that clips what passes behind it, colour shading and distance haze, and a depth-sorted list
// of things to draw back to front. World x is east, y up, z north.

export const SUN = norm([-0.45, 0.78, -0.42]);
export const HAZE = [196, 214, 222];

export function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export function makeCamera(x, y, z, yaw, pitch, fovDeg, W, H) {
  const f = (W / 2) / Math.tan((fovDeg * Math.PI) / 360);
  return { x, y, z, yaw, pitch, cy: Math.cos(yaw), sy: Math.sin(yaw), cp: Math.cos(pitch), sp: Math.sin(pitch), f, W, H, ox: W / 2, oy: H / 2, near: 0.6 };
}

// World point to camera space: x right, y up, z forward.
export function toCam(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const xr = dx * cam.cy - dz * cam.sy;
  const zf = dx * cam.sy + dz * cam.cy;
  return [xr, dy * cam.cp - zf * cam.sp, dy * cam.sp + zf * cam.cp];
}

export function depthOf(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const zf = dx * cam.sy + dz * cam.cy;
  return dy * cam.sp + zf * cam.cp;
}

export function projectPoint(cam, x, y, z) {
  const c = toCam(cam, x, y, z);
  if (c[2] < cam.near) return null;
  return [cam.ox + (cam.f * c[0]) / c[2], cam.oy - (cam.f * c[1]) / c[2], c[2]];
}

// Clip a camera-space polygon to the near plane.
function clipNear(poly, near) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ain = a[2] >= near, bin = b[2] >= near;
    if (ain) out.push(a);
    if (ain !== bin) {
      const t = (near - a[2]) / (b[2] - a[2]);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, near]);
    }
  }
  return out;
}

// Project a world polygon (flat array x,y,z,...) to a screen path; null when it is off screen.
export function screenPoly(cam, pts) {
  const n = pts.length / 3;
  const c = new Array(n);
  let behind = 0;
  for (let i = 0; i < n; i++) {
    c[i] = toCam(cam, pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
    if (c[i][2] < cam.near) behind++;
  }
  if (behind === n) return null;
  const poly = behind ? clipNear(c, cam.near) : c;
  if (poly.length < 2) return null;
  const s = new Array(poly.length * 2);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const sx = cam.ox + (cam.f * p[0]) / p[2];
    const sy = cam.oy - (cam.f * p[1]) / p[2];
    s[i * 2] = sx; s[i * 2 + 1] = sy;
    if (sx < minX) minX = sx; if (sx > maxX) maxX = sx;
    if (sy < minY) minY = sy; if (sy > maxY) maxY = sy;
  }
  if (maxX < 0 || minX > cam.W || maxY < 0 || minY > cam.H) return null;
  return s;
}

export function fillScreen(ctx, s, fill) {
  ctx.beginPath();
  ctx.moveTo(s[0], s[1]);
  for (let i = 2; i < s.length; i += 2) ctx.lineTo(s[i], s[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawPoly(ctx, cam, pts, fill, stroke) {
  const s = screenPoly(cam, pts);
  if (!s) return false;
  fillScreen(ctx, s, fill);
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  return true;
}

export function drawLine3(ctx, cam, a, b, style, width) {
  let ca = toCam(cam, a[0], a[1], a[2]);
  let cb = toCam(cam, b[0], b[1], b[2]);
  if (ca[2] < cam.near && cb[2] < cam.near) return;
  if (ca[2] < cam.near || cb[2] < cam.near) {
    const t = (cam.near - ca[2]) / (cb[2] - ca[2]);
    const m = [ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, cam.near];
    if (ca[2] < cam.near) ca = m; else cb = m;
  }
  ctx.beginPath();
  ctx.moveTo(cam.ox + (cam.f * ca[0]) / ca[2], cam.oy - (cam.f * ca[1]) / ca[2]);
  ctx.lineTo(cam.ox + (cam.f * cb[0]) / cb[2], cam.oy - (cam.f * cb[1]) / cb[2]);
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.stroke();
}

export function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgb(c, a = 1) {
  return a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
}

export function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function shade(c, k) {
  return [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
}

// Distance haze: 0 near, toward 1 far.
export function hazeAt(dist, light) {
  return 1 - Math.exp(-dist / (light?.hazeDist ?? 2600));
}

export function hazed(c, dist, light) {
  return mix(c, light?.haze ?? HAZE, hazeAt(dist, light) * 0.92);
}

// A depth-sorted list of draw calls.
export function createDrawList() {
  return [];
}

export function pushItem(list, depth, draw) {
  list.push({ depth, draw });
}

export function flushList(ctx, list) {
  list.sort((a, b) => b.depth - a.depth);
  for (const it of list) it.draw(ctx);
  list.length = 0;
}

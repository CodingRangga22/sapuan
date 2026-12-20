// The coverage grid over the field: which cells the job must reach, how much load each has had,
// and the tallies the debrief and the medals read. Cells are 2 m squares.

export const CELL = 2;

function targetTest(kind, field) {
  const sw = field.swath;
  switch (kind.target) {
    case 'strips': return (x) => Math.floor((x - field.x0) / sw) % 2 === 0;
    case 'spots': return (x, z) => field.spots.some(([sx, sz]) => (x - sx) ** 2 + (z - sz) ** 2 < 26 * 26);
    case 'dry': return (x) => x < field.x0 + sw * 4;
    case 'frost': return (x, z) => z > field.z0 + (field.z1 - field.z0) * 0.4;
    case 'edges': return (x) => x < field.x0 + sw || x > field.x1 - sw;
    case 'bloom': return (x, z) => Math.abs(z - 3.2 * x) < 95;
    default: return () => true;
  }
}

export function createCoverage(field, kind) {
  const nx = Math.round((field.x1 - field.x0) / CELL);
  const nz = Math.round((field.z1 - field.z0) / CELL);
  const target = new Uint8Array(nx * nz);
  const dose = new Float32Array(nx * nz);
  const test = targetTest(kind, field);
  let targetCount = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = field.x0 + (i + 0.5) * CELL;
      const z = field.z0 + (j + 0.5) * CELL;
      if (test(x, z)) {
        target[j * nx + i] = 1;
        targetCount++;
      }
    }
  }
  return { field, nx, nz, target, dose, targetCount, want: kind.rate / 10000, onField: 0, offField: 0, wasted: 0 };
}

const cross = (ax, az, bx, bz) => ax * bz - az * bx;

// Lay load on every cell whose centre the swath line swept this step: from the segment (p0, half
// widths along a0) to (p1, along a1). perMetre2 is litres per square metre at the swath centre.
export function sweep(cov, p0, a0, w0, p1, a1, w1, perMetre2, patchy) {
  const f = cov.field;
  const c = [
    [p0.x - a0.x * w0 / 2, p0.z - a0.z * w0 / 2],
    [p0.x + a0.x * w0 / 2, p0.z + a0.z * w0 / 2],
    [p1.x + a1.x * w1 / 2, p1.z + a1.z * w1 / 2],
    [p1.x - a1.x * w1 / 2, p1.z - a1.z * w1 / 2],
  ];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of c) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
  }
  const i0 = Math.max(0, Math.floor((minX - f.x0) / CELL));
  const i1 = Math.min(cov.nx - 1, Math.floor((maxX - f.x0) / CELL));
  const j0 = Math.max(0, Math.floor((minZ - f.z0) / CELL));
  const j1 = Math.min(cov.nz - 1, Math.floor((maxZ - f.z0) / CELL));
  if (i0 > i1 || j0 > j1) return 0;
  // Orientation of the quad, so the inside test works whichever way the aircraft flies.
  const area = cross(c[1][0] - c[0][0], c[1][1] - c[0][1], c[2][0] - c[0][0], c[2][1] - c[0][1]);
  const sign = area >= 0 ? 1 : -1;
  const wMid = (w0 + w1) / 2;
  let laid = 0;
  for (let j = j0; j <= j1; j++) {
    const z = f.z0 + (j + 0.5) * CELL;
    for (let i = i0; i <= i1; i++) {
      const x = f.x0 + (i + 0.5) * CELL;
      let inside = true;
      for (let k = 0; k < 4; k++) {
        const [ax, az] = c[k];
        const [bx, bz] = c[(k + 1) % 4];
        const s = cross(bx - ax, bz - az, x - ax, z - az) * sign;
        if (k === 3 ? s <= 0 : s < 0) { inside = false; break; }
      }
      if (!inside) continue;
      // Across-swath position, -0.5..0.5: the fans thin toward the edges.
      const across = ((x - p1.x) * a1.x + (z - p1.z) * a1.z) / wMid;
      let shape = 1.15 - 1.2 * across * across;
      if (patchy > 0) shape *= 1 - patchy * 0.85 * (0.5 + 0.5 * Math.cos(across * Math.PI * 10));
      const add = perMetre2 * Math.max(0.15, shape);
      cov.dose[j * cov.nx + i] += add;
      laid += add * CELL * CELL;
    }
  }
  cov.onField += laid;
  return laid;
}

export function coverageStats(cov) {
  let reached = 0;
  let heavy = 0;
  let offTarget = 0;
  for (let k = 0; k < cov.dose.length; k++) {
    const d = cov.dose[k] / cov.want;
    if (cov.target[k]) {
      if (d >= 0.7) reached++;
      if (d > 2.2) heavy++;
    } else if (d > 0.3) offTarget++;
  }
  return {
    reached,
    target: cov.targetCount,
    share: cov.targetCount ? reached / cov.targetCount : 1,
    heavy,
    offTarget,
  };
}

// Share of the target reached inside the swath of one line (x from lx0 to lx1).
export function lineShare(cov, lx0, lx1) {
  const f = cov.field;
  const i0 = Math.max(0, Math.floor((lx0 - f.x0) / CELL));
  const i1 = Math.min(cov.nx - 1, Math.floor((lx1 - f.x0) / CELL) - 1);
  let target = 0;
  let reached = 0;
  for (let j = 0; j < cov.nz; j++) {
    for (let i = i0; i <= i1; i++) {
      const k = j * cov.nx + i;
      if (!cov.target[k]) continue;
      target++;
      if (cov.dose[k] >= cov.want * 0.7) reached++;
    }
  }
  return { target, reached, share: target ? reached / target : 1 };
}

// True when the cells ahead under the spreader still want load (used by the spreader assist).
export function wantsLoadAt(cov, x, z, halfWidth) {
  const f = cov.field;
  const j = Math.floor((z - f.z0) / CELL);
  if (j < 0 || j >= cov.nz) return false;
  const i0 = Math.max(0, Math.floor((x - halfWidth - f.x0) / CELL));
  const i1 = Math.min(cov.nx - 1, Math.floor((x + halfWidth - f.x0) / CELL));
  for (let i = i0; i <= i1; i++) {
    const k = j * cov.nx + i;
    if (cov.target[k] && cov.dose[k] < cov.want * 0.7) return true;
  }
  return false;
}

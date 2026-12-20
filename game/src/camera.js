// The cameras: a chase view from behind and above that keeps the valley filling the frame and the
// aircraft in the lower middle, a high chase, a low side view, an orbit over the valley for the
// board and a look down on the field for the debrief. Every one eases toward its target and never
// rolls, so the camera does not fight the pilot.

import { makeCamera } from './mesh.js';

export const MODES = ['chase', 'high', 'side'];
export const FOV = 62;

export function createCameraRig() {
  return { mode: 'chase', x: 0, y: 40, z: -200, yaw: 0, pitch: -0.2, ready: false, orbit: 0 };
}

const wrap = (a) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};

function want(rig, ac, track) {
  const yaw = track;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  if (rig.mode === 'high') {
    const back = 92, up = 46;
    return { x: ac.x - fx * back, y: ac.y + up, z: ac.z - fz * back, yaw, pitch: -Math.atan2(up + 6, back + 70) };
  }
  if (rig.mode === 'side') {
    const side = yaw + Math.PI / 2.6;
    const d = 40;
    return { x: ac.x - Math.sin(side) * d, y: ac.y + 7, z: ac.z - Math.cos(side) * d, yaw: side, pitch: -0.16 };
  }
  const back = 46, up = 15;
  return { x: ac.x - fx * back, y: ac.y + up, z: ac.z - fz * back, yaw, pitch: -Math.atan2(up + 3, back + 34) };
}

export function updateChase(rig, ac, dt, snap = false) {
  const speed = Math.hypot(ac.gx, ac.gz);
  const track = speed > 3 ? Math.atan2(ac.gx, ac.gz) : ac.psi;
  // Look between where she points and where she goes, so a crab in crosswind shows.
  const look = ac.psi + wrap(track - ac.psi) * 0.5;
  const w = want(rig, ac, look);
  const k = snap || !rig.ready ? 1 : 1 - Math.exp(-dt * 3.2);
  const ky = snap || !rig.ready ? 1 : 1 - Math.exp(-dt * 2.2);
  rig.x += (w.x - rig.x) * k;
  rig.y += (w.y - rig.y) * k;
  rig.z += (w.z - rig.z) * k;
  rig.yaw += wrap(w.yaw - rig.yaw) * ky;
  rig.pitch += (w.pitch - rig.pitch) * k;
  rig.y = Math.max(rig.y, (ac.y - ac.agl) + 2.5);
  rig.ready = true;
}

// Slow orbit high over the valley, looking at the job field: the board's backdrop.
export function updateOrbit(rig, centre, dt, radius = 760, height = 330) {
  rig.orbit += dt * 0.03;
  const a = rig.orbit + 2.4;
  rig.x = centre.x + Math.sin(a) * radius;
  rig.z = centre.z + Math.cos(a) * radius;
  rig.y = height;
  rig.yaw = Math.atan2(centre.x - rig.x, centre.z - rig.z);
  rig.pitch = -Math.atan2(height, radius) * 0.95;
  rig.ready = false;
}

// Above and south of the field, looking down at the coverage just laid.
export function setDebriefView(rig, field) {
  const cx = (field.x0 + field.x1) / 2;
  rig.x = cx + 60;
  rig.z = field.z0 - 300;
  rig.y = 330;
  rig.yaw = Math.atan2(cx - rig.x, (field.z0 + field.z1) / 2 + 30 - rig.z);
  rig.pitch = -0.72;
  rig.ready = false;
}

export function cameraFor(rig, W, H) {
  return makeCamera(rig.x, rig.y, rig.z, rig.yaw, rig.pitch, FOV, W, H);
}

export function cycleMode(rig) {
  rig.mode = MODES[(MODES.indexOf(rig.mode) + 1) % MODES.length];
  rig.ready = false;
}

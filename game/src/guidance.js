// The route the pilot is cued to fly: the headland turn onto the next swath line (shifted upwind
// to lead the drift), the line itself, and the circuit home to the strip. Each point carries the
// height and speed the cue asks for, so the HUD, the 3D markers and the autopilot all read one plan.

import { planPath, planTurn, nearestOnPath, turnCue, GATE } from './headland-turn.js';
import { nextLine, alongTrack, lineLength } from './swath.js';
import { STRIP } from './fields.js';
import { driftOffset, swathWidth } from './drift.js';
import { stallSpeed, G } from './weight-balance.js';
import { wireHeight } from './hazards.js';

export const CRUISE_H = 22;
const TURN_BANK = (50 * Math.PI) / 180;
const GLIDE = Math.tan((3 * Math.PI) / 180);

const smooth = (t) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

export function bandHeight(kind) {
  return kind.band[0] + 0.3 * (kind.band[1] - kind.band[0]);
}

export function lineSpeed(kind) {
  return (kind.speed[0] + kind.speed[1]) / 2 / 3.6;
}

export function turnSpeed(s) {
  return Math.max(36, stallSpeed(s.spec, s.mass, false, TURN_BANK) * 1.22);
}

export function approachSpeed(s) {
  return Math.max(30, stallSpeed(s.spec, s.mass, true, 0) * 1.3);
}

export function turnRadiusFor(s) {
  const v = turnSpeed(s);
  return Math.max(110, (v * v) / (G * Math.tan(TURN_BANK)));
}

// Mean drift of the load at band height: the line is flown this far upwind of where it should land.
export function leadFor(s) {
  const w = s.wind;
  const rad = (w.fromDeg * Math.PI) / 180;
  const mean = { x: -Math.sin(rad) * w.speed, z: -Math.cos(rad) * w.speed };
  return driftOffset(s.kind, bandHeight(s.kind), mean);
}

function wireOnLine(s, x) {
  for (const span of s.hazards.spans) {
    const lo = Math.min(span.ax, span.bx), hi = Math.max(span.ax, span.bx);
    if (x < lo || x > hi) continue;
    const u = (x - span.ax) / (span.bx - span.ax);
    return { z: span.az + (span.bz - span.az) * u, y: wireHeight(span, u) };
  }
  return null;
}

function pose(ac) {
  return { x: ac.x, z: ac.z, psi: ac.psi };
}

export function planToLine(s, line) {
  const lead = leadFor(s);
  // Edge lines are flown in from the boundary so the swath edge, not its centre, meets the fence.
  const half = swathWidth(s.kind, bandHeight(s.kind)) / 2;
  let edge = 0;
  if (line.x - half < s.field.x0) edge = s.field.x0 - (line.x - half);
  if (line.x + half > s.field.x1) edge = s.field.x1 - (line.x + half);
  const flown = { ...line, x: line.x - lead.x + edge };
  const r = turnRadiusFor(s);
  // Far enough out that a reversal onto the line is one turn away, one turn back: a teardrop.
  const out = Math.max(0, (s.ac.z - line.entryZ) * -line.dir);
  const gate = Math.min(720, Math.max(GATE, out + 2.2 * r + 40));
  const path = planTurn(pose(s.ac), flown, s.field, r, gate);
  path.kind = 'turn';
  path.line = line;
  path.flown = flown;
  path.lead = lead;
  path.wire = wireOnLine(s, flown.x);
  return path;
}

export function planHome(s) {
  const r = turnRadiusFor(s);
  const fafZ = STRIP.threshold - 800;
  const path = planPath(pose(s.ac), { x: STRIP.x, z: fafZ, psi: 0 }, r);
  const aim = STRIP.threshold + 40;
  for (let z = fafZ + 4; z <= STRIP.z1 - 20; z += 4) path.points.push({ x: STRIP.x, z, psi: 0, final: true });
  path.kind = 'home';
  path.aim = aim;
  path.gateIndex = path.points.findIndex((p) => p.final);
  return path;
}

// Choose and plan what comes after the line just flown.
export function planNext(s) {
  if (s.goHome || s.hopper.litres < 1) return planHome(s);
  const last = s.lastLine;
  const line = nextLine(s.field, s.cov, last ? last.i : null, last ? last.dir : 0, s.skip);
  if (!line) return planHome(s);
  return planToLine(s, line);
}

// Height (wheels above ground) and airspeed the cue asks for at path point k.
export function targetAt(s, path, k) {
  const pts = path.points;
  const p = pts[Math.min(pts.length - 1, Math.max(0, k))];
  if (path.kind === 'home') {
    if (!p.final) return { h: CRUISE_H, v: turnSpeed(s), flaps: false };
    const dist = path.aim - p.z;
    return { h: Math.min(CRUISE_H, Math.max(0, dist * GLIDE)), v: approachSpeed(s), flaps: true, final: true, dist };
  }
  if (!p.onLine) return { h: CRUISE_H, v: turnSpeed(s), flaps: false };
  const line = path.line;
  const along = alongTrack(line, p.z);
  const len = lineLength(s.field);
  const band = bandHeight(s.kind);
  let h;
  if (along < -15) h = band + (CRUISE_H - band) * smooth((-15 - along) / 110);
  else if (along <= len + 2) h = band;
  else h = band + (CRUISE_H - band) * smooth((along - len - 2) / 45);
  const wire = path.wire;
  if (wire && s.choices[`wire${line.i}`] === 'over' && Math.abs(p.z - wire.z) < 55) h = Math.max(h, wire.y + 4.5);
  return { h, v: along > -60 && along < len + 10 ? lineSpeed(s.kind) : turnSpeed(s), flaps: false, along, onLine: along >= -5 && along <= len + 5 };
}

export function followPath(s) {
  if (!s.path) return null;
  const near = nearestOnPath(s.path, s.ac.x, s.ac.z, s.pathIndex);
  s.pathIndex = near.index;
  s.pathError = near.distance;
  return near;
}

export function cueText(s) {
  const path = s.path;
  if (!path) return null;
  if (path.kind === 'home') return s.pathIndex >= path.gateIndex ? { text: 'FINAL - LINE UP ON THE STRIP', dir: 0 } : { text: 'HOME TO BATU STRIP', dir: 0 };
  return turnCue(path, s.pathIndex);
}

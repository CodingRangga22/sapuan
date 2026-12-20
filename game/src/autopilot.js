// The autopilot: flies the cued route with the same stick, throttle and boom a pilot has. It is what
// proves every job flyable, what stages the screenshots, and what the keyboard check translates
// into key presses. Its pitch law feeds forward the trim angle of attack for the present weight, so
// it lowers the nose by itself as the hopper drains: the very thing the pilot has to learn.

import { targetAt, followPath, CRUISE_H } from './guidance.js';
import { trimAlpha } from './weight-balance.js';
import { trackAngle } from './flight-model.js';
import { wantsLoadAt } from './coverage.js';
import { landingSwath } from './spray.js';
import { STRIP } from './fields.js';
import { stallSpeed } from './weight-balance.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const wrap = (a) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};

export function createAutopilot() {
  return { integ: 0, boom: false };
}

function lookAhead(path, from, dist) {
  const pts = path.points;
  let k = from;
  let run = 0;
  while (k < pts.length - 1 && run < dist) {
    run += Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].z - pts[k].z);
    k++;
  }
  return k;
}

function holdHeight(s, ap, hT, vT, maxBank, phiDes, flare) {
  const { ac, spec } = s;
  const V = Math.max(ac.V, 10);
  const hErr = hT - ac.agl;
  let vsDes = clamp(0.85 * hErr, -5, 8.5);
  if (flare) vsDes = -0.6 - 0.25 * Math.max(0, ac.agl);
  const gammaDes = Math.asin(clamp(vsDes / V, -0.4, 0.4));
  const alphaT = trimAlpha(spec, s.mass, V) / Math.max(0.5, Math.cos(ac.phi)) - (ac.flapsDown ? spec.flapCL * 0.5 / spec.CLa : 0);
  // Never ask the wing for more than it has: keep the angle of attack a margin under the stall.
  const alphaStall = (spec.CLmax + spec.flapCL * ac.flap - spec.CL0 - spec.flapCL * ac.flap * 0.5) / spec.CLa;
  const thetaMax = ac.gamma + alphaStall - 0.05 - (s.windNow.up ?? 0) / V;
  const thetaDes = Math.min(thetaMax, clamp(alphaT + gammaDes + 0.9 * (gammaDes - ac.gamma), -0.35, 0.45));
  const pitch = clamp(5 * (thetaDes - ac.theta) - 0.25 * ac.q, -1, 1);
  const vErr = vT - ac.V;
  ap.integ = clamp(ap.integ + vErr * 0.01 * (1 / 60), -0.3, 0.3);
  let throttle = clamp(0.42 + 0.14 * vErr + ap.integ + (vsDes > 2 ? 0.25 : 0) + (ac.stallWarn ? 0.5 : 0), 0, 1);
  if (flare && ac.agl < 2.5) throttle = 0;
  const bankLimit = ac.stallWarn ? Math.min(maxBank, 0.35) : maxBank;
  const roll = clamp(2.4 * (clamp(phiDes, -bankLimit, bankLimit) - ac.phi), -1, 1);
  return { pitch, throttle, roll };
}

export function autopilotControls(s, ap) {
  const { ac } = s;
  const ctl = { pitch: 0, roll: 0, yaw: 0, throttle: 0, boom: false, brakes: false, flaps: false, gear: true };

  if (s.phase === 'ground') {
    // Take-off roll along the strip.
    const err = wrap(0 - ac.psi) + (STRIP.x - ac.x) * 0.02;
    ctl.yaw = clamp(err * 3, -1, 1);
    ctl.throttle = 1;
    const vr = stallSpeed(s.spec, s.mass, false, 0) * 0.92;
    ctl.pitch = ac.V > vr ? clamp(4 * (0.2 - ac.theta), -1, 1) : 0;
    return ctl;
  }
  if (s.phase === 'rollout' || s.phase === 'stopped') {
    const north = Math.cos(ac.psi) >= 0;
    const err = wrap((north ? 0 : Math.PI) - ac.psi) - clamp((ac.x - STRIP.x) * 0.04, -0.3, 0.3) * (north ? 1 : -1);
    ctl.yaw = clamp(err * 4, -1, 1);
    ctl.brakes = true;
    ctl.flaps = true;
    return ctl;
  }
  if (s.phase === 'climbout' || !s.path) {
    const c = holdHeight(s, ap, CRUISE_H, 42, 0.2, 0, false);
    return { ...ctl, ...c };
  }

  const near = followPath(s);
  const path = s.path;
  const V = Math.max(ac.V, 20);
  const target = targetAt(s, path, lookAhead(path, near.index, V * 0.9));
  const aimK = lookAhead(path, near.index, clamp(V * 1.25, 35, 85));
  const aim = path.points[aimK];
  const want = Math.atan2(aim.x - ac.x, aim.z - ac.z);
  const err = wrap(want - trackAngle(ac));
  const onLine = !!target.onLine;
  const maxBank = target.final ? (ac.agl < 4 ? 0.12 : 0.3) : onLine ? 0.35 : 0.92;
  let phiDes = clamp(2.4 * err, -maxBank, maxBank);
  if (path.kind === 'home' && path.points[near.index].final) {
    // On final: cross-track and track error, damped, so the strip is met straight and centred.
    const xt = ac.x - STRIP.x;
    phiDes = clamp(-0.016 * xt - 1.1 * wrap(trackAngle(ac)), -maxBank, maxBank);
  }
  const flare = !!target.final && ac.agl < 5;
  const c = holdHeight(s, ap, target.h, target.v, maxBank, phiDes, flare);
  Object.assign(ctl, c);
  ctl.flaps = !!target.flaps;

  // Spreader: on over the target that still wants load, off everywhere else.
  if (path.kind === 'turn' && onLine && ac.agl < 12) {
    const g = landingSwath(ac, s.kind, s.windNow);
    const fwd = 4;
    ctl.boom = s.hopper.litres > 0 && wantsLoadAt(s.cov, g.x + Math.sin(ac.psi) * fwd, g.z + Math.cos(ac.psi) * fwd, g.width * 0.35);
  }
  return ctl;
}

// What the autopilot chooses when a numbered decision is open.
export function autopilotChoice(s) {
  const d = s.decision;
  if (!d) return null;
  if (d.id === 'wire') return d.clearance < 0.6 ? 2 : 1;
  if (d.id === 'headland') return s.hopper.litres > 5 ? 1 : 2;
  if (d.id === 'boom') return 1;
  if (d.id === 'reload') return s.trips < 4 ? 1 : 2;
  return 1;
}

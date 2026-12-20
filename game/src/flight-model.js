// The flight model: a point mass with lift, drag and thrust, flown through pitch rate, roll rate
// and rudder. Mass comes in fresh every step, so the same stick and throttle fly differently as
// the hopper drains: less weight means less angle of attack to hold the band, more climb, more
// float in ground effect and a quicker roll.
// Axes: world x east, y up, z north; heading psi clockwise from north; theta nose-up; phi right-wing-down.

import { G, RHO } from './weight-balance.js';

export const GEAR_H = 1.5; // height of the aircraft's reference point above its wheels

export function createFlightState(at) {
  return {
    x: at.x, y: at.y, z: at.z,
    psi: at.psi ?? 0,
    theta: at.theta ?? 0.03,
    phi: 0,
    V: at.V ?? 0,
    gamma: 0,
    q: 0,
    p: 0,
    throttle: at.throttle ?? 0,
    flap: at.flapsDown ? 1 : 0,
    flapsDown: !!at.flapsDown,
    gearDown: true,
    onGround: !!at.onGround,
    alpha: 0,
    stalled: false,
    stallWarn: false,
    vs: 0,
    gx: 0,
    gz: 0,
    agl: 0,
    lift: 0,
    load: 1,
  };
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function stepFlight(ac, spec, ctl, env, dt) {
  const events = [];
  const m = env.mass;
  const W = m * G;
  const fx = env.effects;

  // Engine and flaps answer with a short lag.
  ac.throttle += clamp(ctl.throttle - ac.throttle, -1.4 * dt, 1.4 * dt);
  ac.flap += clamp((ac.flapsDown ? 1 : 0) - ac.flap, -0.5 * dt, 0.5 * dt);

  const V = Math.max(ac.V, 0.1);
  const qbar = 0.5 * RHO * V * V;
  const agl = ac.y - env.groundH - GEAR_H;
  ac.agl = agl;
  const groundEffect = 1 + 0.12 * clamp(1 - agl / (spec.span * 0.6), 0, 1);

  // Angle of attack, with the updraft adding to it.
  const gustAlpha = ac.onGround ? 0 : (env.wind.up ?? 0) / Math.max(V, 15);
  const alpha = ac.theta - ac.gamma + gustAlpha;
  ac.alpha = alpha;
  const clmax = spec.CLmax + spec.flapCL * ac.flap;
  const alphaStall = (clmax - spec.CL0 - spec.flapCL * ac.flap * 0.5) / spec.CLa;
  let cl = spec.CL0 + spec.flapCL * ac.flap * 0.5 + spec.CLa * clamp(alpha, -0.3, 0.6);
  ac.stalled = !ac.onGround && alpha > alphaStall;
  ac.stallWarn = !ac.onGround && alpha > alphaStall - 0.045 && V > 5;
  if (ac.stalled) cl = clmax * 0.72;
  cl = Math.min(cl, clmax) * groundEffect;

  const L = qbar * spec.wingArea * cl * (fx.lift ?? 1);
  const cd = spec.Cd0 + (ac.gearDown ? spec.gearDrag : 0) + spec.flapDrag * ac.flap
    + (spec.k * cl * cl) / groundEffect + (fx.drag ?? 0) + 0.02 * Math.abs(ctl.yaw);
  const D = qbar * spec.wingArea * cd;
  const thrust = ac.throttle * Math.min(spec.thrustStatic, (spec.eta * spec.power) / V) * (fx.thrust ?? 1);
  ac.lift = L;
  ac.load = L / W;

  // Roll: rate command, a gentle wing-leveller when the stick is centred, heavier rolls slower.
  const rollMax = spec.rollRate * Math.sqrt(spec.refMass / m) * (fx.rollAuthority ?? 1) * clamp(V / 35, 0.3, 1.15);
  let pTarget = Math.abs(ctl.roll) > 0.04 ? ctl.roll * rollMax : -0.55 * ac.phi;
  pTarget += (fx.rollBias ?? 0);
  if (ac.stalled) pTarget += 0.5 * Math.sign(ac.phi || 1);
  ac.p += (pTarget - ac.p) * Math.min(1, 6 * dt);

  // Pitch: rate command; the nose drops on its own past the stall.
  const authority = clamp(V / 45, 0.35, 1.2);
  const qTarget = ctl.pitch * spec.pitchRate * authority - (ac.stalled ? 0.9 * (alpha - alphaStall + 0.05) : 0);
  ac.q += (qTarget - ac.q) * Math.min(1, 8 * dt);

  if (ac.onGround) {
    // Ground roll: wheels hold the track, the nose rotates for lift-off.
    const friction = (env.friction ?? 0.04) + (ctl.brakes ? 0.45 : 0);
    const normal = Math.max(0, W - L);
    let dV = (thrust - D - friction * normal * (V > 0.2 ? 1 : 0)) / m;
    ac.V = Math.max(0, ac.V + dV * dt);
    if (ac.V < 0.25 && thrust < friction * normal) ac.V = 0;
    ac.psi += (ctl.roll * 0.35 + ctl.yaw * 0.5) * clamp(ac.V / 12, 0, 1) * dt;
    const rotate = ac.V > 18 ? ac.q : Math.min(ac.q, 0);
    ac.theta = clamp(ac.theta + rotate * dt, 0.03, 0.24);
    if (ctl.pitch <= 0.05) ac.theta += (0.03 - ac.theta) * Math.min(1, 1.5 * dt);
    ac.phi += (0 - ac.phi) * Math.min(1, 8 * dt);
    ac.p = 0;
    ac.gamma = 0;
    ac.gx = ac.V * Math.sin(ac.psi);
    ac.gz = ac.V * Math.cos(ac.psi);
    ac.x += ac.gx * dt;
    ac.z += ac.gz * dt;
    ac.y = env.groundH + GEAR_H;
    ac.vs = 0;
    if (L > W * 1.01 && ac.V > 20) {
      ac.onGround = false;
      ac.gamma = 0.01;
      events.push({ type: 'liftoff', speed: ac.V });
    }
    return events;
  }

  ac.phi = clamp(ac.phi + ac.p * dt, -1.3, 1.3);
  ac.theta = clamp(ac.theta + ac.q * dt, -0.9, 0.9);

  const cosG = Math.cos(ac.gamma);
  const dV = (thrust - D) / m - G * Math.sin(ac.gamma);
  const dGamma = (L * Math.cos(ac.phi) - W * cosG) / (m * V);
  const dPsi = (L * Math.sin(ac.phi)) / (m * V * Math.max(0.2, cosG)) + ctl.yaw * 0.2;
  ac.V = Math.max(1, ac.V + dV * dt);
  ac.gamma = clamp(ac.gamma + dGamma * dt, -1.2, 1.2);
  ac.psi += dPsi * dt;
  if (ac.psi > Math.PI) ac.psi -= 2 * Math.PI;
  if (ac.psi < -Math.PI) ac.psi += 2 * Math.PI;

  const horizontal = ac.V * Math.cos(ac.gamma);
  ac.gx = horizontal * Math.sin(ac.psi) + env.wind.x;
  ac.gz = horizontal * Math.cos(ac.psi) + env.wind.z;
  ac.vs = ac.V * Math.sin(ac.gamma);
  ac.x += ac.gx * dt;
  ac.z += ac.gz * dt;
  ac.y += ac.vs * dt;

  if (ac.y <= env.groundH + GEAR_H) {
    events.push({ type: 'touchdown', sink: -ac.vs, bank: ac.phi, pitch: ac.theta, speed: ac.V, x: ac.x, z: ac.z, psi: ac.psi });
    ac.y = env.groundH + GEAR_H;
    ac.onGround = true;
    ac.gamma = 0;
    ac.vs = 0;
    ac.V *= 0.97;
  }
  return events;
}

export function groundSpeed(ac) {
  return Math.hypot(ac.gx, ac.gz);
}

export function trackAngle(ac) {
  return Math.atan2(ac.gx, ac.gz);
}

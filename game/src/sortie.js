// One sortie of one job, as a pure step function the browser, the autopilot check and the keyboard
// check all run the same way: take-off, the swath lines and headland turns, strikes, decisions, the
// landing and the reload. Nothing in here touches the page, so one seed replays a sortie exactly.

import { jobById, kindById } from './jobs.js';
import { swathWidth } from './drift.js';
import { fieldById, STRIP, inField } from './fields.js';
import { windById, windAt } from './wind.js';
import { aircraftById } from './hangar.js';
import { allUpMass, stallSpeed } from './weight-balance.js';
import { createHopper, createFuel, burnFuel, hopperFraction } from './hopper.js';
import { createCoverage, coverageStats } from './coverage.js';
import { createFlightState, stepFlight, GEAR_H } from './flight-model.js';
import { createDamage, applyStrike, damageEffects, isWreck, boomHealthy } from './damage.js';
import { buildHazards, checkStrikes, wireAhead } from './hazards.js';
import { createSpray, laySpray } from './spray.js';
import { groundHeight, onStrip } from './valley.js';
import { gradeTouchdown, stoppedOnStrip } from './landing.js';
import { planNext, planToLine, planHome, followPath, targetAt, bandHeight } from './guidance.js';
import { lineStatus, fieldLines, alongTrack, lineLength } from './swath.js';

export const DT = 1 / 60;
export const TIME_LIMIT = 1500;

// The load the briefing suggests: enough for the target with a tenth to spare, at most a full hopper.
export function neededLitres(field, kind) {
  const cov = createCoverage(field, kind);
  const overlap = swathWidth(kind, bandHeight(kind)) / field.swath;
  return cov.targetCount * 4 * (kind.rate / 10000) * overlap * 1.08;
}

// Spreader flow calibrated so the swath laid at band height and mid-window speed gets the rate.
export function calibratedFlow(kind) {
  const mid = (kind.speed[0] + kind.speed[1]) / 2 / 3.6;
  return (kind.rate / 10000) * swathWidth(kind, bandHeight(kind)) * mid;
}

export function suggestedLoad(field, kind, spec) {
  return Math.min(spec.hopper, Math.ceil(neededLitres(field, kind) / 10) * 10);
}

export function createSortie({ jobId, load, aircraftId, visual = false }) {
  const job = jobById(jobId);
  const field = fieldById(job.field);
  const kind = kindById(job.kind);
  const wind = windById(job.wind);
  const spec = aircraftById(aircraftId);
  const litres = load ?? suggestedLoad(field, kind, spec);
  const s = {
    job, field, kind, wind, spec,
    planned: litres,
    hopper: createHopper(spec, kind, litres, calibratedFlow(kind)),
    fuel: createFuel(spec),
    cov: createCoverage(field, kind),
    ac: createFlightState({ x: STRIP.x, y: GEAR_H, z: STRIP.threshold + 4, psi: 0, onGround: true, V: 0 }),
    damage: createDamage(),
    hazards: buildHazards(field, job.seed),
    spray: createSpray(job.seed, visual),
    t: 0,
    phase: 'ground',
    path: null,
    pathIndex: 0,
    pathError: 0,
    lastLine: null,
    flownCount: {},
    skip: [],
    trips: 1,
    goHome: false,
    choices: {},
    decision: null,
    landing: null,
    landings: [],
    strikes: [],
    events: [],
    result: null,
    stoppedFor: 0,
    windNow: { x: 0, z: 0, up: 0, speed: 0 },
    groundAt: groundHeight,
  };
  s.effects = damageEffects(s.damage);
  s.mass = massOf(s);
  return s;
}

export function massOf(s) {
  return allUpMass(s.spec, s.hopper.litres, s.hopper.density, s.fuel.litres);
}

function note(s, type, extra = {}) {
  const ev = { type, t: s.t, ...extra };
  s.events.push(ev);
  return ev;
}

export function openLines(s) {
  return lineStatus(s.cov, fieldLines(s.field)).filter((l) => !l.done && l.target > 0 && !s.skip.includes(l.i));
}

// The numbered choice on screen right now, if any.
function updateDecision(s) {
  const { ac } = s;
  let d = null;
  if (s.phase === 'stopped') {
    const open = openLines(s).length;
    if (open > 0) {
      const load = Math.min(s.spec.hopper, s.planned);
      d = {
        id: 'reload', title: 'ON THE STRIP - FIELD NOT DONE',
        options: [
          { label: 'RELOAD AND FLY THE REST', detail: `crew loads ${Math.round(load)} L, ${open} line${open > 1 ? 's' : ''} open` },
          { label: 'CALL IT A DAY', detail: `debrief at ${Math.round(coverageStats(s.cov).share * 100)}% covered` },
        ],
      };
    }
  } else if (s.path && s.path.kind === 'turn' && s.phase === 'work') {
    const tgt = targetAt(s, s.path, s.pathIndex);
    const wire = tgt.onLine || (tgt.along > -200 && tgt.along < 0) ? wireAhead(s.hazards, ac, 360) : null;
    if (wire && wire.dist > 25) {
      const under = wire.wireY - (bandHeight(s.kind) + GEAR_H + 1.9);
      const lineKey = `wire${s.path.line.i}`;
      d = {
        id: 'wire', key: lineKey, title: `WIRES ${Math.round(wire.dist)} m - UNDER OR OVER`,
        clearance: under,
        chosen: s.choices[lineKey] === 'over' ? 2 : s.choices[lineKey] === 'under' ? 1 : null,
        options: [
          { label: 'UNDER - KEEP THE SWATH', detail: `${under.toFixed(1)} m between fin and wire at band height` },
          { label: 'OVER - SAFE LINE', detail: `climb to ${Math.round(wire.wireY + 4.5)} m, leave a gap of about 90 m` },
        ],
      };
    } else if (!boomHealthy(s.damage) && !s.choices.boom) {
      d = {
        id: 'boom', key: 'boom', title: 'BOOM BENT - SPRAY IS UNEVEN',
        options: [
          { label: 'KEEP SPRAYING', detail: `left ${Math.round(s.damage.boomL * 100)}% / right ${Math.round(s.damage.boomR * 100)}% - stripes in the crop` },
          { label: 'GO HOME AND REFIT', detail: 'land, crew straightens the boom' },
        ],
      };
    } else if (!tgt.onLine && s.pathIndex < s.path.gateIndex && !s.choices[`head${s.path.line.i}-${s.trips}`]) {
      const open = openLines(s).length;
      const perLine = s.hopper.flow * lineLength(s.field) / (s.kind.speed[0] / 3.6 + 2);
      const covers = perLine > 0 ? s.hopper.litres / perLine : 0;
      d = {
        id: 'headland', key: `head${s.path.line.i}-${s.trips}`, title: 'HEADLAND TURN',
        options: [
          { label: `LINE ${s.path.line.i + 1} - PRESS ON`, detail: `${Math.round(s.hopper.litres)} L aboard covers ${covers.toFixed(1)} of ${open} open lines` },
          { label: 'GO HOME AND RELOAD', detail: `lands ${Math.round(s.mass)} kg, crew reloads` },
        ],
      };
    }
  }
  s.decision = d;
}

export function choose(s, n) {
  const d = s.decision;
  if (!d || n < 1 || n > d.options.length) return false;
  note(s, 'choice', { id: d.id, n });
  if (d.id === 'wire') s.choices[d.key] = n === 1 ? 'under' : 'over';
  else if (d.id === 'headland') {
    s.choices[d.key] = n;
    if (n === 2) { s.goHome = true; s.path = planHome(s); s.pathIndex = 0; s.phase = 'home'; }
  } else if (d.id === 'boom') {
    s.choices.boom = n;
    if (n === 2) { s.goHome = true; s.refit = true; s.path = planHome(s); s.pathIndex = 0; s.phase = 'home'; }
  } else if (d.id === 'reload') {
    if (n === 1) reload(s);
    else finish(s, 'called');
  }
  s.decision = null;
  return true;
}

function reload(s) {
  const load = Math.min(s.spec.hopper, s.planned);
  s.hopper.litres = load;
  s.hopper.loaded += load;
  s.fuel.litres = s.fuel.capacity;
  if (s.refit) { s.damage.boomL = 1; s.damage.boomR = 1; s.refit = false; s.choices.boom = 0; }
  s.effects = damageEffects(s.damage);
  Object.assign(s.ac, { x: STRIP.x, z: STRIP.threshold + 4, psi: 0, V: 0, theta: 0.03, phi: 0, gamma: 0, q: 0, p: 0, onGround: true, y: GEAR_H, flapsDown: false });
  s.trips++;
  s.goHome = false;
  s.path = null;
  s.phase = 'ground';
  note(s, 'reload', { litres: load });
}

function finish(s, why) {
  s.phase = 'done';
  s.finishedBy = why;
  s.decision = null;
  note(s, 'finish', { why });
}

function onTouchdown(s, ev) {
  // A bounce during the roll-out is the same landing, unless it comes down hard enough to break her.
  if (s.phase === 'rollout' && ev.sink < 4.2) return;
  const g = gradeTouchdown(ev, s.field);
  if (!s.ac.gearDown) { g.crash = !onStrip(ev.x, ev.z) || g.sink > 1.5; g.grade = g.crash ? 'X' : 'F'; g.verdict = 'BELLY LANDING - GEAR WAS UP'; }
  s.landings.push(g);
  note(s, 'landing', { grade: g.grade, verdict: g.verdict, crash: g.crash });
  if (g.crash) { s.crashed = g.verdict; s.landing = g; finish(s, 'crash'); return; }
  if (g.gearHit) applyStrike(s.damage, 'gear', g.gearHit);
  s.effects = damageEffects(s.damage);
  s.landing = g;
  if (g.onStrip || s.phase === 'home') s.phase = 'rollout';
}

export function stepSortie(s, ctl, dt = DT) {
  if (s.phase === 'done') return;
  s.t += dt;
  const { ac } = s;
  s.windNow = windAt(s.wind, s.t, s.job.seed);
  s.mass = massOf(s);
  ac.flapsDown = !!ctl.flaps;
  ac.gearDown = ctl.gear !== false;
  s.hopper.spreaderOn = !!ctl.boom && !ac.onGround;
  const prev = { x: ac.x, y: ac.y, z: ac.z };
  const gh = groundHeight(ac.x, ac.z);
  const calm = { x: 0, z: 0, up: 0 };
  const evs = stepFlight(ac, s.spec, ctl, {
    mass: s.mass, groundH: gh, wind: ac.onGround ? calm : s.windNow, effects: s.effects,
    friction: onStrip(ac.x, ac.z) ? 0.04 : 0.18,
  }, dt);
  burnFuel(s.fuel, s.spec, ac.throttle, dt);
  if (s.fuel.litres <= 0) ac.throttle = 0;
  laySpray(s.spray, s, dt);

  for (const st of checkStrikes(s.hazards, prev, ac)) {
    applyStrike(s.damage, st.part, st.amount);
    s.strikes.push(st);
    note(s, 'strike', st);
    if (st.what === 'tower' || isWreck(s.damage)) {
      s.crashed = `STRUCK THE ${st.what.toUpperCase()}`;
      finish(s, 'crash');
      return;
    }
  }
  s.effects = damageEffects(s.damage);

  for (const ev of evs) {
    if (ev.type === 'liftoff') {
      note(s, 'liftoff');
      if (s.phase === 'ground') s.phase = 'climbout';
    } else if (ev.type === 'touchdown') {
      onTouchdown(s, ev);
      if (s.phase === 'done') return;
    }
  }

  // Phase changes along the route.
  if (s.phase === 'rollout' && !ac.onGround && ac.agl > 6) s.phase = 'climbout'; // touch and go
  if (s.phase === 'climbout' && ac.agl > 10) {
    s.path = planNext(s);
    s.pathIndex = 0;
    s.phase = s.path.kind === 'home' ? 'home' : 'work';
    note(s, 'plan', { kind: s.path.kind });
  } else if (s.phase === 'work' && s.path) {
    followPath(s);
    const path = s.path;
    if (s.pathError > 140 && !ac.onGround) {
      s.path = planToLine(s, path.line);
      s.pathIndex = 0;
    } else if (s.pathIndex >= path.points.length - 3) {
      const line = path.line;
      s.flownCount[line.i] = (s.flownCount[line.i] ?? 0) + 1;
      const st = lineStatus(s.cov, fieldLines(s.field))[line.i];
      if (!st.done && s.flownCount[line.i] >= 2) s.skip.push(line.i);
      s.lastLine = line;
      s.path = planNext(s);
      s.pathIndex = 0;
      if (s.path.kind === 'home') s.phase = 'home';
      note(s, 'plan', { kind: s.path.kind, line: s.path.line?.i });
    }
  } else if (s.phase === 'home' && s.path) {
    followPath(s);
    if (s.pathError > 200 && !ac.onGround) { s.path = planHome(s); s.pathIndex = 0; }
  }

  if ((s.phase === 'rollout' || s.phase === 'home' || s.phase === 'work') && stoppedOnStrip(ac)) {
    if (!s.landing) s.landing = s.landings[s.landings.length - 1] ?? null;
    s.phase = 'stopped';
    note(s, 'stopped');
    if (openLines(s).length === 0) finish(s, 'complete');
  }
  if (ac.onGround && ac.V < 0.6 && !onStrip(ac.x, ac.z) && s.phase !== 'ground') {
    s.stoppedFor += dt;
    if (s.stoppedFor > 2) { s.landing = s.landings[s.landings.length - 1] ?? null; finish(s, 'field'); return; }
  } else s.stoppedFor = 0;
  if (s.t > TIME_LIMIT) { finish(s, 'time'); return; }
  updateDecision(s);
}

export function sortieSummary(s) {
  const st = coverageStats(s.cov);
  const dropped = s.hopper.dropped;
  return {
    share: st.share,
    reached: st.reached,
    target: st.target,
    dropped,
    offField: s.cov.offField + s.cov.wasted,
    drift: dropped > 0 ? (s.cov.offField + s.cov.wasted) / dropped : 0,
    sensitive: s.spray.orchard + s.spray.ditch + s.spray.village,
    strikes: s.strikes.length,
    landing: s.landing,
    crashed: s.crashed ?? null,
    trips: s.trips,
    time: s.t,
    finishedBy: s.finishedBy ?? null,
    hopperLeft: s.hopper.litres,
    fraction: hopperFraction(s.hopper),
    stall: stallSpeed(s.spec, s.mass) * 3.6,
  };
}

export { inField, alongTrack };

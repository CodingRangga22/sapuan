// The job board's cursor and the load planner: which field, kind and wind is picked, how many litres
// go in the hopper, and what that load does to the aircraft before she leaves the ground. Keys and
// clicks both land here as named actions.

import { JOB_KINDS, jobId, kindById } from './jobs.js';
import { FIELDS, fieldById } from './fields.js';
import { WINDS } from './wind.js';
import { AIRCRAFT } from './hangar.js';
import { allUpMass, handlingSummary } from './weight-balance.js';
import { suggestedLoad, neededLitres } from './sortie.js';

export function createBoard() {
  const b = { field: 0, kind: 0, wind: 0, aircraft: 0, load: 0, custom: false };
  b.load = defaultLoad(b);
  return b;
}

export function boardJobId(b) {
  return jobId(FIELDS[b.field].id, JOB_KINDS[b.kind].id, WINDS[b.wind].id);
}

export function defaultLoad(b) {
  return suggestedLoad(FIELDS[b.field], JOB_KINDS[b.kind], AIRCRAFT[b.aircraft]);
}

const wrapIndex = (i, n) => ((i % n) + n) % n;

export function boardAction(b, act) {
  const spec = AIRCRAFT[b.aircraft];
  switch (act) {
    case 'up': b.kind = wrapIndex(b.kind - 1, JOB_KINDS.length); break;
    case 'down': b.kind = wrapIndex(b.kind + 1, JOB_KINDS.length); break;
    case 'left': b.wind = wrapIndex(b.wind - 1, WINDS.length); break;
    case 'right': b.wind = wrapIndex(b.wind + 1, WINDS.length); break;
    case 'loadUp': b.load = Math.min(spec.hopper, b.load + 50); b.custom = true; return null;
    case 'loadDown': b.load = Math.max(100, b.load - 50); b.custom = true; return null;
    case 'fly': return { jobId: boardJobId(b), load: b.load, aircraftId: spec.id };
    default: return null;
  }
  if (!b.custom) b.load = defaultLoad(b);
  return null;
}

export function pickCell(b, kind, wind) {
  b.kind = kind;
  b.wind = wind;
  if (!b.custom) b.load = defaultLoad(b);
}

// What the planner shows for the load on the board.
export function plannerFor(b) {
  const spec = AIRCRAFT[b.aircraft];
  const kind = JOB_KINDS[b.kind];
  const field = FIELDS[b.field];
  const need = neededLitres(field, kind);
  const full = handlingSummary(spec, allUpMass(spec, b.load, kind.density, spec.fuel), kind.density, b.load);
  const empty = handlingSummary(spec, allUpMass(spec, 0, kind.density, spec.fuel), kind.density, 0);
  return { spec, kind, field, need, load: b.load, trips: Math.max(1, Math.ceil(need / b.load)), full, empty };
}

export { kindById, fieldById };

export const BOARD_KEYS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Equal: 'loadUp', NumpadAdd: 'loadUp', ShiftLeft: 'loadUp', ShiftRight: 'loadUp',
  Minus: 'loadDown', NumpadSubtract: 'loadDown', ControlLeft: 'loadDown', ControlRight: 'loadDown',
  Enter: 'fly', Space: 'fly',
};

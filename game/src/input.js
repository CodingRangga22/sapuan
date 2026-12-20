// Keyboard and mouse, each enough on its own. Keys and pointer events arrive as plain calls, so the
// keyboard check can press the same keys the page does. Held keys move the stick at a set rate and
// let it spring back; Shift and Ctrl walk the throttle lever; a mouse drag is the stick itself.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export const KEYMAP = {
  KeyW: 'pitchDown', KeyS: 'pitchUp', ArrowUp: 'pitchDown', ArrowDown: 'pitchUp',
  KeyA: 'rollLeft', KeyD: 'rollRight', ArrowLeft: 'rollLeft', ArrowRight: 'rollRight',
  KeyQ: 'yawLeft', KeyE: 'yawRight',
  ShiftLeft: 'throttleUp', ShiftRight: 'throttleUp', ControlLeft: 'throttleDown', ControlRight: 'throttleDown',
};

export const PRESSES = {
  Space: 'boom', KeyV: 'flaps', KeyG: 'gear', KeyB: 'brakes', KeyC: 'camera', KeyP: 'pause',
  KeyR: 'restart', KeyM: 'mute', Digit1: 'choose1', Digit2: 'choose2', Enter: 'confirm', Escape: 'back',
  Equal: 'loadUp', Minus: 'loadDown', NumpadAdd: 'loadUp', NumpadSubtract: 'loadDown', KeyH: 'help',
};

export function createInput() {
  return {
    held: new Set(),
    queue: [],
    stick: { pitch: 0, roll: 0, yaw: 0 },
    throttle: 0,
    boom: false,
    flaps: false,
    gear: true,
    brakes: false,
    drag: null,
    mouseStick: null,
  };
}

export function keyDown(inp, code) {
  if (KEYMAP[code]) inp.held.add(KEYMAP[code]);
  if (PRESSES[code]) {
    const act = PRESSES[code];
    if (act === 'brakes') inp.brakes = true;
    else inp.queue.push(act);
  }
}

export function keyUp(inp, code) {
  if (KEYMAP[code]) inp.held.delete(KEYMAP[code]);
  if (PRESSES[code] === 'brakes') inp.brakes = false;
}

export function releaseAll(inp) {
  inp.held.clear();
  inp.brakes = false;
  inp.drag = null;
  inp.mouseStick = null;
}

// Mouse: drag from where the button went down; the offset is the stick, full at 160 px.
export function pointerDown(inp, x, y, button) {
  if (button === 2) { inp.queue.push('boom'); return; }
  inp.drag = { x0: x, y0: y };
  inp.mouseStick = { pitch: 0, roll: 0 };
}

export function pointerMove(inp, x, y) {
  if (!inp.drag) return;
  inp.mouseStick = {
    roll: clamp((x - inp.drag.x0) / 160, -1, 1),
    pitch: clamp((y - inp.drag.y0) / 160, -1, 1),
  };
}

export function pointerUp(inp) {
  inp.drag = null;
  inp.mouseStick = null;
}

export function wheel(inp, deltaY) {
  inp.throttle = clamp(inp.throttle - Math.sign(deltaY) * 0.08, 0, 1);
}

// Boom, flaps and gear are switches the input keeps; the rest are handed back for the game to act on.
export function applyToggles(inp, acts) {
  const rest = [];
  for (const a of acts) {
    if (a === 'boom') inp.boom = !inp.boom;
    else if (a === 'flaps') inp.flaps = !inp.flaps;
    else if (a === 'gear') inp.gear = !inp.gear;
    else rest.push(a);
  }
  return rest;
}

export function takePresses(inp) {
  const q = inp.queue;
  inp.queue = [];
  return q;
}

function toward(v, target, rate, dt) {
  const d = target - v;
  const step = rate * dt;
  return Math.abs(d) <= step ? target : v + Math.sign(d) * step;
}

// The stick, rudder and throttle this frame. Mouse pitch: drag down pulls the nose up.
export function readControls(inp, dt) {
  const h = inp.held;
  const want = {
    pitch: (h.has('pitchUp') ? 1 : 0) - (h.has('pitchDown') ? 1 : 0),
    roll: (h.has('rollRight') ? 1 : 0) - (h.has('rollLeft') ? 1 : 0),
    yaw: (h.has('yawRight') ? 1 : 0) - (h.has('yawLeft') ? 1 : 0),
  };
  for (const axis of ['pitch', 'roll', 'yaw']) {
    const rate = want[axis] !== 0 ? 4.5 : 6;
    inp.stick[axis] = toward(inp.stick[axis], want[axis], rate, dt);
  }
  if (h.has('throttleUp')) inp.throttle = clamp(inp.throttle + 0.6 * dt, 0, 1);
  if (h.has('throttleDown')) inp.throttle = clamp(inp.throttle - 0.6 * dt, 0, 1);
  const m = inp.mouseStick;
  return {
    pitch: m ? m.pitch : inp.stick.pitch,
    roll: m ? m.roll : inp.stick.roll,
    yaw: inp.stick.yaw,
    throttle: inp.throttle,
    boom: inp.boom,
    flaps: inp.flaps,
    gear: inp.gear,
    brakes: inp.brakes,
  };
}

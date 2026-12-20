// Every job playable with the keyboard alone. A key-pressing pilot picks each job on the board with
// the arrow keys, launches it with Enter, then flies it through input.js exactly as the page does:
// it can only hold or release W/S/A/D/Q/E, Shift/Ctrl and B, and tap Space, V, 1 and 2. What it
// wants comes from the autopilot; what reaches the aircraft is whatever those keys produce.
import { createBoard, boardAction, boardJobId, BOARD_KEYS } from '../game/src/board.js';
import { createSortie, stepSortie, choose, sortieSummary, DT } from '../game/src/sortie.js';
import { createAutopilot, autopilotControls, autopilotChoice } from '../game/src/autopilot.js';
import { createInput, keyDown, keyUp, readControls, takePresses, applyToggles } from '../game/src/input.js';
import { JOBS, JOB_KINDS } from '../game/src/jobs.js';
import { WINDS } from '../game/src/wind.js';

function pressBoard(board, code) {
  return boardAction(board, BOARD_KEYS[code]);
}

function hold(inp, code, on) {
  if (on && !inp.heldKeys.has(code)) { keyDown(inp, code); inp.heldKeys.add(code); }
  if (!on && inp.heldKeys.has(code)) { keyUp(inp, code); inp.heldKeys.delete(code); }
}

function tap(inp, code) { keyDown(inp, code); keyUp(inp, code); }

function axis(inp, current, want, upKey, downKey) {
  const up = want > current + 0.02 && want > 0.01;
  const down = want < current - 0.02 && want < -0.01;
  hold(inp, upKey, up);
  hold(inp, downKey, down);
}

let pass = 0, fail = 0, keys = 0;
const board = createBoard();
for (const job of JOBS) {
  // Board: walk the cursor to the job with arrows, launch with Enter.
  const kTarget = JOB_KINDS.findIndex((k) => k.id === job.kind);
  const wTarget = WINDS.findIndex((w) => w.id === job.wind);
  while (board.kind !== kTarget) { pressBoard(board, 'ArrowDown'); keys++; }
  while (board.wind !== wTarget) { pressBoard(board, 'ArrowRight'); keys++; }
  const params = pressBoard(board, 'Enter'); keys++;
  if (!params || params.jobId !== job.id || boardJobId(board) !== job.id) { fail++; console.log(`FAIL ${job.id}: board launched ${params?.jobId}`); continue; }

  const s = createSortie(params);
  const ap = createAutopilot();
  const inp = createInput();
  inp.heldKeys = new Set();
  while (s.phase !== 'done') {
    if (s.decision && s.decision.chosen == null) { tap(inp, `Digit${autopilotChoice(s)}`); keys++; }
    const want = autopilotControls(s, ap);
    axis(inp, inp.stick.pitch, want.pitch, 'KeyS', 'KeyW');
    axis(inp, inp.stick.roll, want.roll, 'KeyD', 'KeyA');
    axis(inp, inp.stick.yaw, want.yaw, 'KeyE', 'KeyQ');
    hold(inp, 'ShiftLeft', want.throttle > inp.throttle + 0.02);
    hold(inp, 'ControlLeft', want.throttle < inp.throttle - 0.02);
    hold(inp, 'KeyB', want.brakes);
    if (want.boom !== inp.boom) { tap(inp, 'Space'); keys++; }
    if (want.flaps !== inp.flaps) { tap(inp, 'KeyV'); keys++; }
    for (const act of applyToggles(inp, takePresses(inp))) {
      if (act === 'choose1') choose(s, 1);
      if (act === 'choose2') choose(s, 2);
    }
    stepSortie(s, readControls(inp, DT), DT);
  }
  const sum = sortieSummary(s);
  const ok = sum.finishedBy === 'complete' && !sum.crashed && sum.landing?.onStrip;
  if (ok) pass++; else { fail++; console.log(`FAIL ${job.id}: ${sum.finishedBy} ${sum.crashed ?? ''} cover ${(sum.share * 100).toFixed(0)}% ${sum.landing?.verdict ?? 'no landing'}`); }
  if (process.env.VERBOSE) console.log(`${job.id.padEnd(34)} ${(sum.share * 100).toFixed(0)}% ${sum.landing?.grade ?? '-'} ${Math.round(sum.time)}s`);
}
console.log(`keyboard-check: ${pass}/${pass + fail} jobs launched from the board and flown to a landing with keys only (${keys} taps besides held keys)`);
process.exitCode = fail ? 1 : 0;

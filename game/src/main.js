// SAPUAN: the page. Owns the canvas, the clock and the three screens - board, flying, debrief - and
// passes keys and pointer events to input.js. The sortie runs on a fixed 60 Hz step; drawing
// happens once a frame. ?shot=... hands the page to the shot director instead.

import { FIELDS } from './fields.js';
import { kindById } from './jobs.js';
import { createSortie, stepSortie, choose, sortieSummary, DT } from './sortie.js';
import { createAutopilot, autopilotControls, autopilotChoice } from './autopilot.js';
import { createInput, keyDown, keyUp, pointerDown, pointerMove, pointerUp, wheel, readControls, takePresses, applyToggles, releaseAll } from './input.js';
import { createBoard, boardAction, pickCell, BOARD_KEYS } from './board.js';
import { loadCareer, saveCareer, debrief, recordJob, medalCount } from './career.js';
import { buildHazards } from './hazards.js';
import { createWorld, drawWorld } from './render-world.js';
import { buildAircraftMesh, aircraftItem, drawShadow } from './render-aircraft.js';
import { createCameraRig, updateChase, updateOrbit, setDebriefView, cameraFor, cycleMode } from './camera.js';
import { flushList } from './mesh.js';
import { createHud, resetHud, drawFlightHud, W, H } from './render-hud.js';
import { drawBoard, drawDebrief, drawPause } from './screens.js';
import { radioLine, CREW } from './radio.js';
import { createAudio, startAudio, setMuted, updateAudio, blip } from './audio.js';
import { handlingSummary } from './weight-balance.js';
import { targetAt, bandHeight } from './guidance.js';
import { landingSwath } from './spray.js';
import { runShot } from './shots.js';

export function makeGame(canvas) {
  const ctx = canvas.getContext('2d');
  const field = FIELDS[0];
  const storage = typeof localStorage !== 'undefined' ? localStorage : null;
  const g = {
    canvas, ctx, field,
    mode: 'board',
    world: createWorld(field, buildHazards(field, 77)),
    mesh: null,
    rig: createCameraRig(),
    hud: createHud(),
    input: createInput(),
    board: createBoard(),
    career: loadCareer(storage),
    storage,
    audio: createAudio(),
    sortie: null,
    params: null,
    paused: false,
    auto: false,
    ap: createAutopilot(),
    doneFor: 0,
    report: null,
    summary: null,
    lastEvents: 0,
  };
  g.mesh = buildAircraftMesh(createSortie({ jobId: 'long-acre/broadcast/calm' }).spec);
  return g;
}

export function startSortie(g, params) {
  g.params = params;
  g.sortie = createSortie({ ...params, visual: true });
  g.world.hazards = g.sortie.hazards;
  g.sortie.bandH = bandHeight(g.sortie.kind);
  g.sortie.cueTarget = (k) => targetAt(g.sortie, g.sortie.path, k).h;
  g.input = createInput();
  g.ap = createAutopilot();
  g.mode = 'fly';
  g.paused = false;
  g.doneFor = 0;
  g.lastEvents = 0;
  g.rig.ready = false;
}

export function finishToDebrief(g) {
  const s = g.sortie;
  g.summary = sortieSummary(s);
  g.report = debrief(g.summary, s.kind, s.field);
  recordJob(g.career, s.job.id, g.report);
  saveCareer(g.storage, g.career);
  g.mode = 'debrief';
  setDebriefView(g.rig, s.field);
}

export function stepGame(g, dt) {
  if (g.mode !== 'fly' || g.paused) return;
  const s = g.sortie;
  if (s.phase === 'done') {
    g.doneFor += dt;
    if (g.doneFor > 2.2) finishToDebrief(g);
    return;
  }
  let ctl;
  if (g.auto) {
    if (s.decision && s.decision.chosen == null) choose(s, autopilotChoice(s));
    ctl = autopilotControls(s, g.ap);
    g.input.throttle = ctl.throttle;
    g.input.boom = ctl.boom;
    g.input.flaps = ctl.flaps;
  } else {
    ctl = readControls(g.input, dt);
  }
  stepSortie(s, ctl, dt);
  for (let k = g.lastEvents; k < s.events.length; k++) {
    const e = s.events[k];
    if (e.type === 'strike') blip(g.audio, 'strike');
    if (e.type === 'landing') blip(g.audio, 'thump');
    if (e.type === 'choice') blip(g.audio, 'choice');
  }
  g.lastEvents = s.events.length;
}

function act(g, a) {
  if (a === 'mute') { setMuted(g.audio, !g.audio.muted); return; }
  if (g.mode === 'board') {
    const res = boardAction(g.board, a);
    if (res) startSortie(g, res);
    return;
  }
  if (g.mode === 'debrief') {
    if (a === 'toBoard' || a === 'fly' || a === 'confirm') { g.mode = 'board'; g.rig.ready = false; }
    if (a === 'again' || a === 'restart') startSortie(g, g.params);
    return;
  }
  const s = g.sortie;
  if (a === 'pause') g.paused = !g.paused;
  else if (a === 'restart') startSortie(g, g.params);
  else if (a === 'camera') cycleMode(g.rig);
  else if (a === 'back') { g.mode = 'board'; g.rig.ready = false; }
  else if (a === 'help') g.auto = !g.auto;
  else if (a === 'choose1') choose(s, 1);
  else if (a === 'choose2') choose(s, 2);
  else if (a === 'tab-GEAR') g.input.gear = !g.input.gear;
  else if (a === 'tab-FLAP') g.input.flaps = !g.input.flaps;
  else if (a === 'tab-BOOM') g.input.boom = !g.input.boom;
  else if (a === 'confirm' && s.phase === 'done') finishToDebrief(g);
}

export function handleKey(g, code, down) {
  startAudio(g.audio);
  if (g.mode === 'board') {
    if (!down) return;
    if (code === 'KeyM') act(g, 'mute');
    else if (BOARD_KEYS[code]) act(g, BOARD_KEYS[code]);
    return;
  }
  if (g.mode === 'debrief') {
    if (!down) return;
    if (code === 'Enter' || code === 'Space' || code === 'Escape') act(g, 'toBoard');
    if (code === 'KeyR') act(g, 'again');
    if (code === 'KeyM') act(g, 'mute');
    return;
  }
  if (down) keyDown(g.input, code); else keyUp(g.input, code);
  for (const a of applyToggles(g.input, takePresses(g.input))) act(g, a);
}

function hit(g, x, y) {
  for (const b of g.hud.buttons) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
  return null;
}

export function handlePointer(g, type, x, y, button) {
  startAudio(g.audio);
  if (type === 'down') {
    const id = hit(g, x, y);
    if (g.mode === 'board') {
      if (!id) return;
      const m = /^cell-(\d+)-(\d+)$/.exec(id);
      if (m) pickCell(g.board, +m[1], +m[2]);
      else act(g, id);
      return;
    }
    if (g.mode === 'debrief') { if (id) act(g, id); return; }
    if (g.paused && button === 0) { g.paused = false; return; }
    if (id && button === 0) { act(g, id); return; }
    pointerDown(g.input, x, y, button);
    for (const a of applyToggles(g.input, takePresses(g.input))) act(g, a);
  } else if (type === 'move') pointerMove(g.input, x, y);
  else if (type === 'up') pointerUp(g.input);
}

export function handleWheel(g, deltaY) {
  if (g.mode === 'fly') wheel(g.input, deltaY);
  else if (g.mode === 'board') act(g, deltaY < 0 ? 'loadUp' : 'loadDown');
}

// Draw one frame. opts.noSky paints the sky magenta and leaves out the HUD, for the terrain measure.
export function drawGame(g, dt, opts = {}) {
  const { ctx } = g;
  const s = g.sortie;
  if (g.mode === 'board') updateOrbit(g.rig, { x: 40, z: 40 }, dt);
  else if (g.mode === 'fly' && s) updateChase(g.rig, s.ac, dt);
  const cam = cameraFor(g.rig, W, H);
  const list = [];
  const view = {
    mode: g.mode, sortie: s, cov: g.mode === 'board' ? null : s?.cov, windNow: s?.windNow,
    noSky: opts.noSky,
  };
  drawWorld(ctx, cam, g.world, view, list);
  let bounds = null;
  if (s && g.mode !== 'board' && !opts.noAircraft) {
    const placed = aircraftItem(list, cam, g.mesh, s.ac, { onBounds: (b) => { bounds = b; } });
    drawShadow(ctx, cam, placed, s.ac);
  }
  flushList(ctx, list);
  g.lastBounds = bounds;
  if (opts.noHud) return cam;
  resetHud(g.hud);
  if (g.mode === 'board') drawBoard(ctx, g.hud, g.board, { ...g.career, wonMedals: medalCount(g.career) }, boardRadio(g));
  else if (g.mode === 'debrief') drawDebrief(ctx, g.hud, s, g.summary, g.report, radioLine(s));
  else if (s) {
    const h = handlingSummary(s.spec, s.mass, s.hopper.density, s.hopper.litres);
    const line = s.path?.kind === 'turn' ? s.path.line : null;
    let off = 0;
    if (line) { const sw = landingSwath(s.ac, s.kind, s.windNow); off = (sw.x - line.x) * line.dir; }
    drawFlightHud(ctx, g.hud, s, {
      handling: { climb: h.climb, radius: h.radius },
      swathOffset: off,
      lightbar: !!line && !!s.path.points[s.pathIndex]?.onLine,
      career: { won: medalCount(g.career) },
      buttons: [
        { id: 'help', label: 'AUTO', on: g.auto },
        { id: 'camera', label: 'CAM' },
        { id: 'pause', label: 'PAUSE', on: g.paused },
        { id: 'mute', label: 'MUTE', on: g.audio.muted },
        { id: 'back', label: 'BOARD' },
      ],
    });
    if (g.paused) drawPause(ctx, g.hud);
  }
  return cam;
}

function boardRadio(g) {
  const kind = kindById(['broadcast', 'strip', 'spot', 'pellets', 'irrigate', 'frost', 'firebreak', 'pollen'][g.board.kind]);
  const heavy = g.board.load * kind.density;
  return heavy > 900 ? `${g.board.load} litres is ${Math.round(heavy)} kg, Rani. She will be a pig off the strip and soft in the first turns.` : `${g.board.load} litres of ${kind.load.toLowerCase()}. Light enough - but she gets lighter every pass, mind the band.`;
}

function fitCanvas(canvas) {
  const k = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = `${Math.floor(W * k)}px`;
  canvas.style.height = `${Math.floor(H * k)}px`;
}

function toCanvas(canvas, e) {
  const r = canvas.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
}

export function boot() {
  const canvas = document.getElementById('game');
  canvas.width = W;
  canvas.height = H;
  fitCanvas(canvas);
  window.addEventListener('resize', () => fitCanvas(canvas));
  const g = makeGame(canvas);
  window.__game = g;
  const params = new URLSearchParams(location.search);
  if (params.get('shot')) { runShot(g, params.get('shot'), Number(params.get('seed') ?? 1)); return; }
  const block = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);
  window.addEventListener('keydown', (e) => { if (block.has(e.code) || e.ctrlKey) e.preventDefault(); if (!e.repeat) handleKey(g, e.code, true); });
  window.addEventListener('keyup', (e) => { handleKey(g, e.code, false); });
  window.addEventListener('blur', () => releaseAll(g.input));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => { const [x, y] = toCanvas(canvas, e); canvas.setPointerCapture(e.pointerId); handlePointer(g, 'down', x, y, e.button); });
  canvas.addEventListener('pointermove', (e) => { const [x, y] = toCanvas(canvas, e); handlePointer(g, 'move', x, y, e.button); });
  canvas.addEventListener('pointerup', (e) => { handlePointer(g, 'up', 0, 0, e.button); });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); handleWheel(g, e.deltaY); }, { passive: false });
  let last = performance.now();
  let acc = 0;
  const frame = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    let steps = 0;
    while (acc >= DT && steps < 6) { stepGame(g, DT); acc -= DT; steps++; }
    if (steps === 6) acc = 0;
    drawGame(g, dt);
    updateAudio(g.audio, g.sortie, g.mode === 'fly' && !g.paused);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

export { CREW };

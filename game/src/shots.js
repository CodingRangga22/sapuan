// The shot director: stages the four screenshots from a seed by flying real sorties with the
// autopilot up to the moment wanted, then measures the frame - terrain share, the tallest number,
// the aircraft's width and contrast, and any HUD overlap - and leaves both on window.__shot.

import { createSortie, stepSortie, choose, sortieSummary, DT } from './sortie.js';
import { createAutopilot, autopilotControls, autopilotChoice } from './autopilot.js';
import { debrief, recordJob } from './career.js';
import { pickCell } from './board.js';
import { startSortie, drawGame, finishToDebrief } from './main.js';
import { layoutProblems, W, H } from './render-hud.js';
import { setDebriefView } from './camera.js';

function fly(g, until, chooseIf = () => true, maxT = 1500) {
  const s = g.sortie;
  const ap = createAutopilot();
  while (s.phase !== 'done' && s.t < maxT) {
    if (s.decision && s.decision.chosen == null && chooseIf(s.decision)) choose(s, autopilotChoice(s));
    const ctl = autopilotControls(s, ap);
    g.input.throttle = ctl.throttle;
    g.input.boom = ctl.boom;
    stepSortie(s, ctl, DT);
    if (until(s)) return true;
  }
  return false;
}

const flownLines = (s) => Object.values(s.flownCount).reduce((a, b) => a + b, 0);

const STAGES = {
  cover(g) {
    startSortie(g, { jobId: 'long-acre/irrigate/breeze' });
    fly(g, (s) => s.path?.kind === 'turn' && s.path.points[s.pathIndex]?.onLine && s.hopper.spreaderOn
      && flownLines(s) >= 2 && s.path.line.dir > 0 && s.ac.z > -95 && s.ac.z < -80);
  },
  decision(g) {
    startSortie(g, { jobId: 'long-acre/pellets/gusty' });
    fly(g, (s) => s.decision?.id === 'headland' && Math.abs(s.ac.phi) > 0.6 && s.hopper.litres < s.planned * 0.45, (d) => d.id !== 'headland');
    g.rig.mode = 'chase';
  },
  debrief(g) {
    startSortie(g, { jobId: 'long-acre/broadcast/crosswind' });
    fly(g, () => false);
    finishToDebrief(g);
    setDebriefView(g.rig, g.field);
  },
  board(g) {
    for (const id of ['long-acre/broadcast/calm', 'long-acre/strip/breeze', 'long-acre/irrigate/calm', 'long-acre/frost/breeze', 'long-acre/spot/crosswind', 'long-acre/firebreak/gusty']) {
      const s = createSortie({ jobId: id });
      const ap = createAutopilot();
      while (s.phase !== 'done') {
        if (s.decision && s.decision.chosen == null) choose(s, autopilotChoice(s));
        stepSortie(s, autopilotControls(s, ap), DT);
      }
      recordJob(g.career, id, debrief(sortieSummary(s), s.kind, s.field));
    }
    g.mode = 'board';
    pickCell(g.board, 3, 2);
    g.rig.orbit = 0.35;
  },
};

function grab(ctx) {
  return ctx.getImageData(0, 0, W, H).data;
}

const lum = (r, g, b) => {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

export function measure(g) {
  const ctx = g.ctx;
  drawGame(g, 0, { noSky: true, noHud: true });
  const a = grab(ctx);
  let ground = 0;
  for (let i = 0; i < a.length; i += 4) if (!(a[i] === 255 && a[i + 1] === 0 && a[i + 2] === 255)) ground++;
  const metrics = { terrainShare: ground / (W * H) };
  if (g.sortie && g.mode === 'fly') {
    drawGame(g, 0, { noHud: true, noAircraft: true });
    const bg = grab(ctx);
    drawGame(g, 0, { noHud: true });
    const fg = grab(ctx);
    const b = g.lastBounds;
    let n = 0, lf = 0, lb = 0;
    for (let i = 0; i < fg.length; i += 4) {
      if (Math.abs(fg[i] - bg[i]) + Math.abs(fg[i + 1] - bg[i + 1]) + Math.abs(fg[i + 2] - bg[i + 2]) < 30) continue;
      n++;
      lf += lum(fg[i], fg[i + 1], fg[i + 2]);
      lb += lum(bg[i], bg[i + 1], bg[i + 2]);
    }
    if (n) { lf /= n; lb /= n; }
    metrics.aircraftWidth = b ? (b.maxX - b.minX) / W : 0;
    metrics.aircraftPixels = n;
    metrics.contrast = n ? (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05) : 0;
  }
  drawGame(g, 0);
  metrics.largestNumberPx = Math.round(g.hud.maxNumber);
  metrics.layout = layoutProblems(g.hud);
  return metrics;
}

export function runShot(g, name, seed) {
  const stage = STAGES[name] ?? STAGES.cover;
  g.seed = seed;
  stage(g);
  g.rig.ready = false;
  drawGame(g, 0);
  const metrics = measure(g);
  window.__shot = { ready: true, name, metrics };
}

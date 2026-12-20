// The two screens that are not flying, both drawn over the live valley: the job board (job grid with
// medals, the load planner that shows what the litres do to the aircraft, the hangar card and the
// valley map) and the debrief (the coverage you laid, medals, pay and the landing verdict).

import { JOB_KINDS, MEDALS, jobId } from './jobs.js';
import { WINDS, windLabel } from './wind.js';
import { FIELDS, STRIP } from './fields.js';
import { riverX } from './valley.js';
import { plannerFor } from './board.js';
import { W, H, text, number, panelBox, ruleBand, counterStrip, stripButtons, banner, radioBox, decisionBox } from './render-hud.js';
import { CREW } from './radio.js';

function button(ctx, hud, id, x, y, w, h, label, sub, primary) {
  ctx.fillStyle = primary ? '#f2b63a' : 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
  text(ctx, hud, label, x + w / 2, y + h / 2 + (sub ? 2 : 9), primary ? 28 : 18, primary ? '#16120a' : '#ffffff', 'center', 'bold', null);
  if (sub) text(ctx, hud, sub, x + w / 2, y + h - 9, 13, primary ? '#3a2c0a' : '#cfc8b4', 'center', 'bold', null);
  hud.buttons.push({ id, x, y, w, h });
}

function medalDots(ctx, x, y, bits, r = 6) {
  for (let k = 0; k < 3; k++) {
    ctx.fillStyle = bits & (1 << k) ? ['#f2c230', '#7cd8ff', '#7cf08f'][k] : 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.arc(x + k * (r * 2 + 4), y, r, 0, Math.PI * 2); ctx.fill();
  }
}

function valleyMap(ctx, hud, x, y, w, h, field) {
  panelBox(ctx, hud, 'map', x, y, w, h, 'VALLEY MAP');
  const sc = 0.17;
  const cx = x + w / 2 - 20, cy = y + h / 2 + 14;
  const P = (wx, wz) => [cx + wx * sc, cy - wz * sc];
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 6, y + 34, w - 12, h - 40); ctx.clip();
  ctx.strokeStyle = '#5c9ac0'; ctx.lineWidth = 4;
  ctx.beginPath();
  for (let z = -800; z <= 800; z += 40) { const [px, py] = P(riverX(z), z); if (z === -800) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
  ctx.stroke();
  const o = field.orchard;
  ctx.fillStyle = '#4f7a36'; let [a, b] = P(o.x0, o.z1); ctx.fillRect(a, b, (o.x1 - o.x0) * sc, (o.z1 - o.z0) * sc);
  ctx.fillStyle = '#d6b24c'; [a, b] = P(field.x0, field.z1); ctx.fillRect(a, b, (field.x1 - field.x0) * sc, (field.z1 - field.z0) * sc);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(a, b, (field.x1 - field.x0) * sc, (field.z1 - field.z0) * sc);
  ctx.fillStyle = '#b89a6c'; [a, b] = P(STRIP.x - 10, STRIP.z1); ctx.fillRect(a, b, 20 * sc + 1, (STRIP.z1 - STRIP.z0) * sc);
  ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5;
  for (const wl of field.wires) { ctx.beginPath(); wl.poles.forEach(([px, pz], i) => { const [sx, sy] = P(px, pz); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); }); ctx.stroke(); }
  ctx.strokeStyle = '#2f6b34'; ctx.lineWidth = 4;
  for (const wb of field.windbreaks) { const [p, q] = P(wb.ax, wb.az); const [r, t] = P(wb.bx, wb.bz); ctx.beginPath(); ctx.moveTo(p, q); ctx.lineTo(r, t); ctx.stroke(); }
  ctx.fillStyle = '#c0392b'; [a, b] = P(300, -130); ctx.fillRect(a - 3, b - 3, 6, 6);
  ctx.fillStyle = '#d4826a'; [a, b] = P(520, 230); ctx.beginPath(); ctx.arc(a, b, 9, 0, 7); ctx.fill();
  ctx.restore();
  const lab = (s, wx, wz, col = '#ffffff') => { const [px, py] = P(wx, wz); text(ctx, hud, s, px, py, 12, col, 'center', 'bold', null); };
  lab(field.name, 0, 0, '#16120a');
  lab('STRIP', STRIP.x + 40, STRIP.z0 - 30);
  lab('ORCHARD', -117, -230);
  lab('VILLAGE', 520, 290);
  lab('RIVER', -290, 470, '#9fd2f0');
}

export function drawBoard(ctx, hud, board, career, radio) {
  ruleBand(ctx, hud);
  const field = FIELDS[board.field];
  panelBox(ctx, hud, 'title', 16, 68, 560, 60, null);
  text(ctx, hud, 'JOB BOARD \u00b7 BATU STRIP', 32, 106, 26, '#ffffff', 'left', 'bold', 'title');
  number(ctx, hud, `RM ${career.purse.toLocaleString('en-US')}`, 560, 108, 28, '#f2c230', 'right', 'title');

  const gx = 16, gy = 140, gw = 560, gh = 446;
  panelBox(ctx, hud, 'grid', gx, gy, gw, gh, `${field.name} \u00b7 ${JOB_KINDS.length} KINDS x ${WINDS.length} WINDS`);
  const colW = 96, rowH = 47, left = gx + 182, top = gy + 64;
  WINDS.forEach((w, c) => text(ctx, hud, w.name, left + c * colW + colW / 2, top - 10, 13, '#f2b63a', 'center', 'bold', 'grid'));
  JOB_KINDS.forEach((k, r) => {
    const y = top + r * rowH;
    text(ctx, hud, k.name.length > 20 ? k.name.slice(0, 19) + '.' : k.name, gx + 14, y + 22, 13, r === board.kind ? '#ffffff' : '#cfc8b4', 'left', 'bold', 'grid');
    text(ctx, hud, `${k.load} \u00b7 ${k.rate} L/ha`, gx + 14, y + 38, 11, '#8f968f', 'left', 'bold', 'grid');
    WINDS.forEach((w, c) => {
      const x = left + c * colW;
      const id = jobId(field.id, k.id, w.id);
      const sel = r === board.kind && c === board.wind;
      ctx.fillStyle = sel ? 'rgba(242,182,58,0.35)' : 'rgba(255,255,255,0.06)';
      ctx.beginPath(); ctx.roundRect(x + 3, y + 3, colW - 6, rowH - 6, 5); ctx.fill();
      if (sel) { ctx.strokeStyle = '#f2b63a'; ctx.lineWidth = 2; ctx.stroke(); }
      medalDots(ctx, x + 18, y + 18, career.medals[id] ?? 0, 5);
      const best = career.best[id];
      text(ctx, hud, best ? `RM ${best}` : `RM ${k.pay * 5}`, x + colW / 2, y + 38, 11, best ? '#ffffff' : '#7f868c', 'center', 'bold', 'grid');
      hud.buttons.push({ id: `cell-${r}-${c}`, x: x + 3, y: y + 3, w: colW - 6, h: rowH - 6 });
    });
  });

  const plan = plannerFor(board);
  const px = 592, py = 140, pw = 340, ph = 300;
  panelBox(ctx, hud, 'planner', px, py, pw, ph, 'LOAD PLANNER');
  text(ctx, hud, `${plan.kind.name}`, px + 16, py + 50, 14, '#f2b63a', 'left', 'bold', 'planner');
  text(ctx, hud, `${windLabel(WINDS[board.wind])} \u00b7 band ${plan.kind.band[0]}-${plan.kind.band[1]} m \u00b7 ${plan.kind.speed[0]}-${plan.kind.speed[1]} km/h`, px + 16, py + 68, 12, '#cfc8b4', 'left', 'bold', 'planner');
  const nw = number(ctx, hud, String(plan.load), px + 70, py + 128, 60, '#ffffff', 'left', 'planner');
  text(ctx, hud, `L ${plan.kind.load}`, px + 76 + nw, py + 122, 16, '#cfc8b4', 'left', 'bold', 'planner');
  button(ctx, hud, 'loadDown', px + 16, py + 84, 44, 44, '-', null, false);
  button(ctx, hud, 'loadUp', px + pw - 60, py + 84, 44, 44, '+', null, false);
  const rows = [
    ['ALL-UP', `${Math.round(plan.full.mass).toLocaleString('en-US')} kg`, `${Math.round(plan.empty.mass).toLocaleString('en-US')} kg`],
    ['STALL', `${Math.round(plan.full.stallKmh)} km/h`, `${Math.round(plan.empty.stallKmh)} km/h`],
    ['CLIMB', `${plan.full.climb.toFixed(1)} m/s`, `${plan.empty.climb.toFixed(1)} m/s`],
    ['TURN', `${Math.round(plan.full.radius)} m`, `${Math.round(plan.empty.radius)} m`],
  ];
  text(ctx, hud, 'FULL', px + 186, py + 156, 12, '#f2b63a', 'right', 'bold', 'planner');
  text(ctx, hud, 'EMPTY', px + pw - 16, py + 156, 12, '#7cf08f', 'right', 'bold', 'planner');
  rows.forEach(([l, a, b], i) => {
    const y = py + 180 + i * 24;
    text(ctx, hud, l, px + 16, y, 15, '#cfc8b4', 'left', 'bold', 'planner');
    text(ctx, hud, a, px + 186, y, 16, '#ffffff', 'right', 'bold', 'planner');
    text(ctx, hud, b, px + pw - 16, y, 16, '#ffffff', 'right', 'bold', 'planner');
  });
  const trips = plan.trips;
  text(ctx, hud, `NEEDS ${Math.round(plan.need)} L \u00b7 ${trips === 1 ? 'ONE TRIP' : `${trips} TRIPS`}`, px + 16, py + ph - 14, 16, trips === 1 ? '#7cf08f' : '#ffb04a', 'left', 'bold', 'planner');

  button(ctx, hud, 'fly', px, py + ph + 14, pw, 72, 'FLY THIS JOB', 'ENTER \u00b7 CLICK', true);
  hud.rects.push({ id: 'flybtn', x: px, y: py + ph + 14, w: pw, h: 72 });

  const hx = 948, hy = 140, hw = 316, hh = 176;
  const spec = plan.spec;
  panelBox(ctx, hud, 'hangar', hx, hy, hw, hh, 'HANGAR');
  text(ctx, hud, spec.name, hx + 16, hy + 56, 24, '#ffffff', 'left', 'bold', 'hangar');
  text(ctx, hud, spec.role.toUpperCase(), hx + 16, hy + 76, 12, '#f2b63a', 'left', 'bold', 'hangar');
  const specs = [['HOPPER', `${spec.hopper} L`], ['EMPTY', `${spec.empty} kg`], ['WING', `${spec.wingArea} m\u00b2 \u00b7 ${spec.span} m`], ['ROLL', `${Math.round(spec.rollRate * 57)}\u00b0/s at ${spec.refMass} kg`]];
  specs.forEach(([l, v], i) => {
    text(ctx, hud, l, hx + 16, hy + 102 + i * 20, 13, '#cfc8b4', 'left', 'bold', 'hangar');
    text(ctx, hud, v, hx + hw - 16, hy + 102 + i * 20, 14, '#ffffff', 'right', 'bold', 'hangar');
  });
  valleyMap(ctx, hud, hx, 328, hw, 258, field);

  radioBox(ctx, hud, radio, 16, 600);
  panelBox(ctx, hud, 'controls', 318, 600, 946, 112, 'CONTROLS \u00b7 KEYBOARD OR MOUSE ALONE');
  const keys = [
    'W/S pitch   A/D roll   Q/E rudder   SHIFT/CTRL throttle   SPACE boom   V flaps   G gear   B brakes',
    'C camera   P pause   R restart   M mute   1/2 decide   board: ARROWS pick, +/- load, ENTER fly',
    'MOUSE: drag = stick   wheel = throttle   right-click = boom   click tabs, options and buttons',
  ];
  keys.forEach((k, i) => text(ctx, hud, k, 334, 656 + i * 20, 14, '#e9e3d2', 'left', 'bold', 'controls'));
  counterStrip(ctx, hud, { won: career.wonMedals });
  stripButtons(ctx, hud, [{ id: 'mute', label: 'MUTE' }]);
}

export function drawDebrief(ctx, hud, s, sum, report, radio) {
  ruleBand(ctx, hud);
  const share = Math.round(sum.share * 100);
  const grade = sum.crashed ? 'CRASHED' : sum.landing ? `LANDING ${sum.landing.grade}` : 'NO LANDING';
  banner(ctx, hud, sum.crashed ? `${sum.crashed}` : `FIELD ${share}% COVERED \u00b7 ${grade}`, sum.crashed ? '#e2483a' : share >= 90 ? '#7cf08f' : '#f2c230');

  panelBox(ctx, hud, 'legend', 16, 104, 270, 330, 'WHAT YOU LAID');
  number(ctx, hud, `${share}%`, 32, 410, 66, share >= 90 ? '#7cf08f' : '#ffb04a', 'left', 'legend');
  text(ctx, hud, 'OF THE TARGET', 270, 410, 13, '#cfc8b4', 'right', 'bold', 'legend');
  const leg = [['#6f8433', 'LAID - dose reached'], ['#d6403a', 'MISSED - target dry'], ['#7846aa', 'DOUBLED - over twice']];
  leg.forEach(([c, l], i) => {
    ctx.fillStyle = c; ctx.fillRect(32, 140 + i * 26, 20, 16);
    text(ctx, hud, l, 62, 153 + i * 26, 15, '#ffffff', 'left', 'bold', 'legend');
  });
  const facts = [
    ['DROPPED', `${Math.round(sum.dropped)} L`],
    ['DRIFTED OFF', `${(sum.drift * 100).toFixed(1)}%`],
    ['ON ORCHARD / DITCH', `${Math.round(sum.sensitive)} L`],
    ['STRIKES', String(sum.strikes)],
    ['TRIPS', String(sum.trips)],
  ];
  facts.forEach(([l, v], i) => {
    text(ctx, hud, l, 32, 238 + i * 20, 13, '#cfc8b4', 'left', 'bold', 'legend');
    text(ctx, hud, v, 270, 238 + i * 20, 15, '#ffffff', 'right', 'bold', 'legend');
  });

  const x = 884, y = 104, w = 380, h = 470;
  panelBox(ctx, hud, 'debrief', x, y, w, h, `DEBRIEF \u00b7 ${s.kind.name}`);
  text(ctx, hud, `${s.field.name} \u00b7 ${windLabel(s.wind)}`, x + 16, y + 50, 13, '#f2b63a', 'left', 'bold', 'debrief');
  MEDALS.forEach((m, i) => {
    const mx = x + 66 + i * 124, my = y + 104;
    const won = report.medals[i];
    ctx.fillStyle = won ? ['#f2c230', '#7cd8ff', '#7cf08f'][i] : 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.arc(mx, my, 30, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = won ? '#ffffff' : 'rgba(255,255,255,0.3)'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, hud, won ? '\u2713' : '-', mx, my + 12, 32, won ? '#16120a' : '#7f868c', 'center', 'bold', 'debrief');
    const words = m.name.split(' ');
    text(ctx, hud, words[0], mx, my + 52, 13, '#ffffff', 'center', 'bold', 'debrief');
    text(ctx, hud, words.slice(1).join(' '), mx, my + 68, 13, '#ffffff', 'center', 'bold', 'debrief');
  });
  report.lines.slice(0, 7).forEach((l, i) => {
    const ly = y + 218 + i * 24;
    text(ctx, hud, l.label.length > 34 ? l.label.slice(0, 33) + '.' : l.label, x + 16, ly, 14, '#e9e3d2', 'left', 'bold', 'debrief');
    text(ctx, hud, `${l.value >= 0 ? '+' : '-'}${Math.abs(l.value)}`, x + w - 16, ly, 16, l.value >= 0 ? '#7cf08f' : '#ff6a5a', 'right', 'bold', 'debrief');
  });
  ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x + 16, y + 392, w - 32, 2);
  text(ctx, hud, 'PAID', x + 16, y + 426, 20, '#cfc8b4', 'left', 'bold', 'debrief');
  number(ctx, hud, `RM ${report.pay}`, x + w - 16, y + 430, 34, '#f2c230', 'right', 'debrief');
  const verdict = sum.crashed ?? sum.landing?.verdict ?? 'did not land on the strip';
  text(ctx, hud, verdict.length > 44 ? verdict.slice(0, 43) + '.' : verdict, x + 16, y + h - 14, 13, '#ffffff', 'left', 'bold', 'debrief');

  button(ctx, hud, 'toBoard', 884, 590, 186, 56, 'JOB BOARD', 'ENTER', true);
  button(ctx, hud, 'again', 1078, 590, 186, 56, 'FLY AGAIN', 'R', false);
  hud.rects.push({ id: 'dbbuttons', x: 884, y: 590, w: 380, h: 56 });
  radioBox(ctx, hud, radio, 16, 600);
  counterStrip(ctx, hud, null);
}

export function drawPause(ctx, hud) {
  ctx.fillStyle = 'rgba(8,10,12,0.55)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, hud, 'PAUSED', W / 2, H / 2 - 10, 64, '#ffffff', 'center', 'bold', null);
  text(ctx, hud, 'P or click to fly on \u00b7 R restarts the job \u00b7 ESC to the board', W / 2, H / 2 + 34, 18, '#e9e3d2', 'center', 'bold', null);
}

export { decisionBox, CREW };

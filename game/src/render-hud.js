// The flying HUD at 1280 x 800: the rule across the top, a heading ribbon, four big corner boxes
// (speed against the crop's window, height against the spray band, the job card with its medals
// ticking, the airframe and hopper with what the weight does to the stall), one banner naming the
// moment, the numbered decision, Pak Harun on the radio, the panel, and the content counts.

import { drawPanel, drawTabs, drawLightbar } from './panel.js';
import { PARTS } from './damage.js';
import { CREW, radioLine } from './radio.js';
import { coverageStats } from './coverage.js';
import { windLabel } from './wind.js';
import { CONTENT, MEDALS } from './jobs.js';
import { AIRCRAFT } from './hangar.js';
import { stallSpeed } from './weight-balance.js';
import { driftShare } from './spray.js';
import { openLines } from './sortie.js';
import { fieldLines } from './swath.js';

export const W = 1280, H = 800;
export const RULE = 'EVERY LITRE YOU SPRAY MAKES HER LIGHTER AND HARDER TO HOLD DOWN';

export function createHud() {
  return { rects: [], labels: [], buttons: [], maxNumber: 0 };
}

export function resetHud(hud) {
  hud.rects.length = 0;
  hud.labels.length = 0;
  hud.buttons.length = 0;
  hud.maxNumber = 0;
}

const FONT = 'Arial, Helvetica, sans-serif';

export function text(ctx, hud, str, x, y, size, color, align = 'left', weight = 'bold', box = null) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
  const w = ctx.measureText(str).width;
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  hud.labels.push({ str, x: x0, y: y - size * 0.74, w, h: size * 0.74, box });
  return w;
}

export function number(ctx, hud, str, x, y, size, color, align = 'left', box = null) {
  hud.maxNumber = Math.max(hud.maxNumber, size * 0.72);
  return text(ctx, hud, str, x, y, size, color, align, 'bold', box);
}

export function panelBox(ctx, hud, id, x, y, w, h, title, accent = '#f2b63a') {
  ctx.fillStyle = 'rgba(10,16,20,0.66)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (title) {
    ctx.fillStyle = accent;
    ctx.fillRect(x + 12, y + 11, 4, 16);
    text(ctx, hud, title, x + 22, y + 25, 15, '#e9e3d2', 'left', 'bold', id);
  }
  hud.rects.push({ id, x, y, w, h });
}

export function ruleBand(ctx, hud) {
  ctx.fillStyle = 'rgba(12,16,20,0.84)';
  ctx.fillRect(0, 0, W, 56);
  ctx.fillStyle = '#f2b63a';
  ctx.fillRect(0, 54, W, 3);
  ctx.fillStyle = '#e8442a';
  ctx.beginPath(); ctx.roundRect(14, 9, 136, 38, 6); ctx.fill();
  text(ctx, hud, 'SAPUAN', 82, 37, 26, '#fff7e8', 'center', 'bold', 'rule');
  text(ctx, hud, RULE, 164 + (W - 178) / 2, 38, 27, '#fff7e8', 'center', 'bold', 'rule');
  hud.rects.push({ id: 'rule', x: 0, y: 0, w: W, h: 57 });
}

export function counterStrip(ctx, hud, career) {
  ctx.fillStyle = 'rgba(8,10,12,0.9)';
  ctx.fillRect(0, H - 22, W, 22);
  const medals = CONTENT.jobs * CONTENT.medals;
  const s = `${CONTENT.jobs} JOBS  \u00b7  ${CONTENT.fields} FIELD  \u00b7  ${CONTENT.kinds} JOB KINDS  \u00b7  ${CONTENT.winds} WINDS  \u00b7  ${AIRCRAFT.length} AIRCRAFT  \u00b7  ${PARTS.length} DAMAGE PARTS  \u00b7  ${CONTENT.medals} MEDALS A JOB  \u00b7  ${medals} MEDALS${career ? `  \u00b7  WON ${career.won}` : ''}`;
  text(ctx, hud, s, 16, H - 6, 14, '#cfc8b4', 'left', 'bold', 'strip');
  hud.rects.push({ id: 'strip', x: 0, y: H - 22, w: W, h: 22 });
}

// Small buttons for the mouse: camera, pause, mute, quit - on the counter strip's right end.
export function stripButtons(ctx, hud, items) {
  let x = W - 10;
  for (const it of [...items].reverse()) {
    ctx.font = `bold 13px ${FONT}`;
    const w = ctx.measureText(it.label).width + 18;
    x -= w;
    ctx.fillStyle = it.on ? '#f2b63a' : 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.roundRect(x, H - 20, w - 4, 18, 4); ctx.fill();
    ctx.fillStyle = it.on ? '#1a1206' : '#e9e3d2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(it.label, x + (w - 4) / 2, H - 10);
    hud.buttons.push({ id: it.id, x, y: H - 20, w: w - 4, h: 18 });
  }
}

function headingRibbon(ctx, hud, psi) {
  const x0 = 400, w = 480, y = 64, h = 32;
  ctx.fillStyle = 'rgba(10,16,20,0.66)';
  ctx.beginPath(); ctx.roundRect(x0, y, w, h, 6); ctx.fill();
  const deg = ((psi * 180) / Math.PI + 360) % 360;
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y, w, h); ctx.clip();
  const pxPerDeg = 4;
  ctx.strokeStyle = '#d9d3c2';
  ctx.fillStyle = '#d9d3c2';
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center';
  for (let k = Math.floor((deg - 70) / 5) * 5; k <= deg + 70; k += 5) {
    const x = x0 + w / 2 + (k - deg) * pxPerDeg;
    const v = ((k % 360) + 360) % 360;
    ctx.lineWidth = v % 30 === 0 ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + h - (v % 30 === 0 ? 12 : 6)); ctx.stroke();
    if (v % 30 === 0) {
      const name = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[v] ?? String(v / 10).padStart(2, '0');
      ctx.fillText(name, x, y + 15);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#f2b63a';
  ctx.beginPath(); ctx.roundRect(640 - 30, y + h - 2, 60, 24, 4); ctx.fill();
  text(ctx, hud, String(Math.round(deg) % 360).padStart(3, '0'), 640, y + h + 17, 18, '#1a1206', 'center', 'bold', 'heading');
  hud.rects.push({ id: 'heading', x: x0, y, w, h: h + 22 });
}

function chip(ctx, hud, str, x, y, color, box) {
  ctx.font = `bold 14px ${FONT}`;
  const w = ctx.measureText(str).width + 14;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y - 15, w, 20, 4); ctx.fill();
  text(ctx, hud, str, x + 7, y, 14, '#10140f', 'left', 'bold', box);
  return w;
}

function speedBox(ctx, hud, d) {
  const x = 16, y = 104, w = 250, h = 140;
  panelBox(ctx, hud, 'speed', x, y, w, h, 'AIRSPEED');
  const st = d.kmh < d.window[0] ? 'SLOW' : d.kmh > d.window[1] ? 'FAST' : 'IN WINDOW';
  const col = st === 'IN WINDOW' ? '#7cf08f' : '#ffb04a';
  const nw = number(ctx, hud, String(Math.round(d.kmh)), x + 16, y + 94, 68, d.stallWarn ? '#ff6a5a' : '#ffffff', 'left', 'speed');
  text(ctx, hud, 'km/h', x + 22 + nw, y + 92, 18, '#cfc8b4', 'left', 'bold', 'speed');
  chip(ctx, hud, `${st} ${d.window[0]}-${d.window[1]}`, x + 14, y + 124, col, 'speed');
  text(ctx, hud, `THR ${Math.round(d.throttle * 100)}%`, x + w - 12, y + 25, 15, '#cfc8b4', 'right', 'bold', 'speed');
}

function heightBox(ctx, hud, d) {
  const x = W - 266, y = 104, w = 250, h = 140;
  panelBox(ctx, hud, 'height', x, y, w, h, 'HEIGHT OVER CROP');
  const st = d.agl < d.band[0] ? 'LOW' : d.agl > d.band[1] ? 'HIGH' : 'IN BAND';
  const col = st === 'IN BAND' ? '#7cf08f' : st === 'LOW' ? '#ff6a5a' : '#ffb04a';
  const v = d.agl < 10 ? d.agl.toFixed(1) : String(Math.round(d.agl));
  const nw = number(ctx, hud, v, x + 16, y + 94, 68, '#ffffff', 'left', 'height');
  text(ctx, hud, 'm', x + 22 + nw, y + 92, 18, '#cfc8b4', 'left', 'bold', 'height');
  chip(ctx, hud, `${st} ${d.band[0]}-${d.band[1]} m`, x + 14, y + 124, col, 'height');
  const vs = Math.abs(d.vs) < 0.05 ? '0.0' : d.vs > 0 ? `+${d.vs.toFixed(1)}` : d.vs.toFixed(1);
  text(ctx, hud, `${vs} m/s`, x + w - 12, y + 25, 15, '#cfc8b4', 'right', 'bold', 'height');
}

function tick(ctx, x, y, ok) {
  ctx.strokeStyle = ok ? '#7cf08f' : '#7f868c';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y - 13, 15, 15);
  if (ok) {
    ctx.beginPath(); ctx.moveTo(x + 3, y - 6); ctx.lineTo(x + 7, y - 2); ctx.lineTo(x + 13, y - 12); ctx.stroke();
  }
}

function jobBox(ctx, hud, s) {
  const x = 16, y = 256, w = 250, h = 182;
  panelBox(ctx, hud, 'job', x, y, w, h, s.kind.name.length > 22 ? s.kind.name.split(' ').slice(0, 2).join(' ') : s.kind.name);
  text(ctx, hud, `${s.field.name} \u00b7 ${s.field.crop.toUpperCase()} \u00b7 ${s.hopper.capacity ? s.kind.load : ''}`, x + 14, y + 48, 13, '#f2b63a', 'left', 'bold', 'job');
  text(ctx, hud, windLabel(s.wind), x + 14, y + 66, 13, '#cfc8b4', 'left', 'bold', 'job');
  const st = coverageStats(s.cov);
  const drift = driftShare(s);
  const rows = [
    [`${MEDALS[0].name.split(' ')[0]} 90%`, `${Math.round(st.share * 100)}%`, st.share >= 0.9],
    ['DRIFT UNDER 5%', `${(drift * 100).toFixed(1)}%`, drift < 0.05 && s.hopper.dropped > 0],
    ['NOTHING STRUCK', String(s.strikes.length), s.strikes.length === 0],
  ];
  rows.forEach(([label, val, ok], i) => {
    const ry = y + 96 + i * 26;
    tick(ctx, x + 14, ry, ok);
    text(ctx, hud, label, x + 38, ry, 15, '#e9e3d2', 'left', 'bold', 'job');
    text(ctx, hud, val, x + w - 14, ry, 17, ok ? '#7cf08f' : '#ffffff', 'right', 'bold', 'job');
  });
  const lines = fieldLines(s.field).length;
  const open = openLines(s).length;
  text(ctx, hud, `LINES ${lines - open}/${lines} DONE \u00b7 TRIP ${s.trips}`, x + 14, y + h - 12, 14, '#cfc8b4', 'left', 'bold', 'job');
}

function partColour(v) {
  return v > 0.85 ? '#4fc96a' : v > 0.45 ? '#f2b63a' : '#e2483a';
}

// Top view of the aircraft, each part coloured by its health.
function airframe(ctx, x, y, dmg) {
  const p = (id) => partColour(dmg[id]);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = p('wingL'); ctx.fillRect(-50, -6, 44, 14);
  ctx.fillStyle = p('wingR'); ctx.fillRect(6, -6, 44, 14);
  ctx.fillStyle = p('boomL'); ctx.fillRect(-46, 11, 42, 3);
  ctx.fillStyle = p('boomR'); ctx.fillRect(4, 11, 42, 3);
  ctx.fillStyle = '#d9d3c2'; ctx.beginPath(); ctx.roundRect(-6, -26, 12, 62, 5); ctx.fill();
  ctx.fillStyle = p('prop'); ctx.fillRect(-14, -31, 28, 4);
  ctx.fillStyle = p('tail'); ctx.fillRect(-16, 30, 32, 7);
  ctx.fillStyle = p('gear'); ctx.beginPath(); ctx.arc(-11, -12, 3.5, 0, 7); ctx.arc(11, -12, 3.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#f2c230'; ctx.fillRect(-4, -20, 8, 12);
  ctx.restore();
}

function airframeBox(ctx, hud, s, d) {
  const x = W - 266, y = 256, w = 250, h = 182;
  panelBox(ctx, hud, 'airframe', x, y, w, h, 'HOPPER & AIRFRAME');
  airframe(ctx, x + 62, y + 92, s.damage);
  const nw = number(ctx, hud, String(Math.round(s.hopper.litres)), x + 122, y + 82, 40, '#ffffff', 'left', 'airframe');
  text(ctx, hud, 'L', x + 126 + nw, y + 80, 16, '#cfc8b4', 'left', 'bold', 'airframe');
  const frac = s.hopper.capacity ? s.hopper.litres / s.hopper.capacity : 0;
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x + 122, y + 90, 112, 8);
  ctx.fillStyle = '#f2c230'; ctx.fillRect(x + 122, y + 90, 112 * frac, 8);
  text(ctx, hud, `${Math.round(d.mass).toLocaleString('en-US')} kg`, x + 122, y + 120, 17, '#ffffff', 'left', 'bold', 'airframe');
  const stallNow = Math.round(d.stallKmh), stallFull = Math.round(d.stallFullKmh);
  text(ctx, hud, `STALL ${stallNow} km/h`, x + 14, y + 152, 16, '#ffffff', 'left', 'bold', 'airframe');
  text(ctx, hud, `was ${stallFull} full`, x + w - 14, y + 152, 14, '#f2b63a', 'right', 'bold', 'airframe');
  text(ctx, hud, `${Math.round(d.climb * 10) / 10} m/s climb \u00b7 ${Math.round(d.radius)} m turn`, x + 14, y + 172, 13, '#cfc8b4', 'left', 'bold', 'airframe');
}

export function banner(ctx, hud, str, color) {
  if (!str) return;
  ctx.font = `bold 26px ${FONT}`;
  const w = Math.min(560, ctx.measureText(str).width + 40);
  const x = 640 - w / 2, y = 124;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y, w, 42, 21); ctx.fill();
  text(ctx, hud, str, 640, y + 30, 26, color === '#f2c230' || color === '#7cf08f' ? '#16120a' : '#ffffff', 'center', 'bold', 'banner');
  hud.rects.push({ id: 'banner', x, y, w, h: 42 });
}

export function decisionBox(ctx, hud, d, x = W - 366, y = 452) {
  if (!d) return;
  const w = 350, h = 154;
  panelBox(ctx, hud, 'decision', x, y, w, h, d.title, '#e8442a');
  d.options.forEach((o, i) => {
    const oy = y + 42 + i * 54;
    const chosen = d.chosen === i + 1;
    ctx.fillStyle = chosen ? 'rgba(242,182,58,0.28)' : 'rgba(255,255,255,0.06)';
    ctx.beginPath(); ctx.roundRect(x + 10, oy, w - 20, 48, 6); ctx.fill();
    ctx.fillStyle = '#f2b63a';
    ctx.beginPath(); ctx.roundRect(x + 18, oy + 9, 28, 28, 5); ctx.fill();
    text(ctx, hud, String(i + 1), x + 32, oy + 31, 20, '#16120a', 'center', 'bold', 'decision');
    text(ctx, hud, o.label, x + 56, oy + 21, 16, '#ffffff', 'left', 'bold', 'decision');
    text(ctx, hud, o.detail, x + 56, oy + 40, 13, '#cfc8b4', 'left', 'bold', 'decision');
    hud.buttons.push({ id: `choose${i + 1}`, x: x + 10, y: oy, w: w - 20, h: 48 });
  });
}

// Pak Harun's portrait, drawn: cap, face, moustache, headset.
export function portrait(ctx, x, y, r) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#7fa6b8'; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.fillStyle = '#2f5d3a'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.95, r * 0.9, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#a8734c'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.08, r * 0.46, r * 0.56, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9c1a8'; ctx.beginPath(); ctx.ellipse(x, y - r * 0.38, r * 0.52, r * 0.24, 0, Math.PI, 0); ctx.fill();
  ctx.fillRect(x - r * 0.52, y - r * 0.4, r * 0.9, r * 0.08);
  ctx.fillStyle = '#2a1d14'; ctx.fillRect(x - r * 0.2, y - r * 0.05, r * 0.1, r * 0.08); ctx.fillRect(x + r * 0.1, y - r * 0.05, r * 0.1, r * 0.08);
  ctx.fillStyle = '#3b2a20'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.26, r * 0.22, r * 0.07, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1d1f22'; ctx.lineWidth = r * 0.1;
  ctx.beginPath(); ctx.arc(x, y - r * 0.05, r * 0.55, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  ctx.fillStyle = '#1d1f22'; ctx.beginPath(); ctx.arc(x - r * 0.5, y + r * 0.05, r * 0.13, 0, 7); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#f2b63a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
}

function wrapText(ctx, str, maxW, size) {
  ctx.font = `bold ${size}px ${FONT}`;
  const words = str.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function radioBox(ctx, hud, line, x = 16, y = 452) {
  const w = 290, h = 112;
  panelBox(ctx, hud, 'radio', x, y, w, h, null);
  portrait(ctx, x + 46, y + 56, 34);
  text(ctx, hud, `${CREW.name} \u00b7 ${CREW.role}`, x + 92, y + 26, 13, '#f2b63a', 'left', 'bold', 'radio');
  const lines = wrapText(ctx, line, w - 104, 15).slice(0, 4);
  lines.forEach((l, i) => text(ctx, hud, l, x + 92, y + 48 + i * 19, 15, '#ffffff', 'left', 'bold', 'radio'));
}

// What the moment is called, and its colour.
export function momentFor(s) {
  const ac = s.ac;
  const last = s.events[s.events.length - 1];
  if (last && last.type === 'strike' && s.t - last.t < 3) return [`${last.what.toUpperCase()} STRIKE - ${last.part.replace(/[LR]$/, '').toUpperCase()} HIT`, '#e2483a'];
  if (ac.stallWarn) return ['STALL - LOWER THE NOSE', '#e2483a'];
  if (s.phase === 'ground') return [s.trips > 1 ? `TRIP ${s.trips} - FULL THROTTLE, ROLL` : 'TAKE-OFF - FULL THROTTLE', '#f2c230'];
  if (s.phase === 'climbout') return ['CLIMB OUT', '#7cf08f'];
  if (s.phase === 'home') return [s.path && s.pathIndex >= s.path.gateIndex ? 'FINAL - BATU STRIP' : 'HOME TO RELOAD', '#f2c230'];
  if (s.phase === 'rollout') return ['ROLL-OUT - BRAKES', '#f2c230'];
  if (s.phase === 'stopped') return ['ON THE STRIP', '#7cf08f'];
  if (s.decision?.id === 'wire') return ['WIRES AHEAD - UNDER OR OVER', '#e8442a'];
  const on = s.path?.points[s.pathIndex]?.onLine;
  if (on && s.hopper.spreaderOn) return [`LINE ${s.path.line.i + 1} - BOOM ON`, '#7cf08f'];
  if (on) return [`LINE ${s.path.line.i + 1} - INTO THE BAND`, '#f2c230'];
  return ['HEADLAND TURN', '#f2c230'];
}

export function hudData(s) {
  const ac = s.ac;
  const full = s.planned * s.hopper.density;
  const mFull = s.mass - s.hopper.litres * s.hopper.density + full;
  return {
    kmh: ac.V * 3.6,
    agl: Math.max(0, ac.agl),
    vs: ac.vs,
    pitch: ac.theta,
    bank: ac.phi,
    throttle: ac.throttle,
    window: s.kind.speed,
    band: s.kind.band,
    stallKmh: stallSpeed(s.spec, s.mass, ac.flapsDown) * 3.6,
    stallFullKmh: stallSpeed(s.spec, mFull) * 3.6,
    stallWarn: ac.stallWarn,
    mass: s.mass,
    litres: s.hopper.litres,
    hopperCap: s.hopper.capacity,
    loadName: s.kind.load,
    fuel: s.fuel.litres,
    fuelCap: s.fuel.capacity,
    gearDown: ac.gearDown,
    flaps: ac.flapsDown,
    boom: s.hopper.spreaderOn,
    boomBent: s.damage.boomL < 0.85 || s.damage.boomR < 0.85,
  };
}

export function drawFlightHud(ctx, hud, s, extra) {
  const d = { ...hudData(s), ...extra.handling };
  ruleBand(ctx, hud);
  headingRibbon(ctx, hud, s.ac.psi);
  speedBox(ctx, hud, d);
  heightBox(ctx, hud, d);
  jobBox(ctx, hud, s);
  airframeBox(ctx, hud, s, d);
  const [msg, col] = momentFor(s);
  banner(ctx, hud, msg, col);
  decisionBox(ctx, hud, s.decision);
  radioBox(ctx, hud, radioLine(s));
  drawLightbar(ctx, extra.swathOffset ?? 0, extra.lightbar, hud);
  drawTabs(ctx, d, hud);
  drawPanel(ctx, d, hud);
  counterStrip(ctx, hud, extra.career);
  stripButtons(ctx, hud, extra.buttons ?? []);
}

// Overlaps between boxes, and labels that leave their box or the frame: printed by the shot review.
export function layoutProblems(hud) {
  const out = [];
  const R = hud.rects;
  for (let i = 0; i < R.length; i++) {
    const a = R[i];
    if (a.x < 0 || a.y < 0 || a.x + a.w > W + 0.5 || a.y + a.h > H + 0.5) out.push(`${a.id} leaves the frame`);
    for (let j = i + 1; j < R.length; j++) {
      const b = R[j];
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) out.push(`${a.id} overlaps ${b.id}`);
    }
  }
  for (const l of hud.labels) {
    const box = R.find((r) => r.id === l.box);
    if (!box) continue;
    if (l.x < box.x - 1 || l.x + l.w > box.x + box.w + 1 || l.y < box.y - 1 || l.y + l.h > box.y + box.h + 1) out.push(`label "${l.str.slice(0, 24)}" leaves ${box.id}`);
  }
  return out;
}

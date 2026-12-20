// The instrument panel at the bottom centre: six lit round gauges in a riveted rim - airspeed with
// the crop's speed window, attitude, radar height with the spray band, vertical speed, hopper litres
// and fuel - with the warning tabs and the swath lightbar above them.

const TAU = Math.PI * 2;

export const PANEL = { x: 318, y: 652, w: 644, h: 124, r: 47 };

function face(ctx, cx, cy, r) {
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
  g.addColorStop(0, '#2b3036');
  g.addColorStop(1, '#101316');
  ctx.fillStyle = '#8c8f92';
  ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3d4146';
  ctx.beginPath(); ctx.arc(cx, cy, r + 2.5, 0, TAU); ctx.fill();
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
}

function glass(ctx, cx, cy, r) {
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r * 0.2, cy + r * 0.4);
  g.addColorStop(0, 'rgba(255,255,255,0.16)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.02)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
}

// A dial from value lo to hi swept over the given arc; arcs of colour; needle.
function dial(ctx, cx, cy, r, opt) {
  face(ctx, cx, cy, r);
  const a0 = opt.a0 ?? Math.PI * 0.75, a1 = opt.a1 ?? Math.PI * 2.25;
  const at = (v) => a0 + ((Math.min(opt.hi, Math.max(opt.lo, v)) - opt.lo) / (opt.hi - opt.lo)) * (a1 - a0);
  for (const arc of opt.arcs ?? []) {
    ctx.strokeStyle = arc.c;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy, r - 6, at(arc.from), at(arc.to)); ctx.stroke();
  }
  ctx.strokeStyle = '#e8e4d8';
  ctx.fillStyle = '#e8e4d8';
  ctx.font = 'bold 10px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let v = opt.lo; v <= opt.hi + 1e-6; v += opt.step) {
    const a = at(v);
    const major = Math.round((v - opt.lo) / opt.step) % (opt.every ?? 2) === 0;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
    ctx.lineTo(cx + Math.cos(a) * (r - (major ? 11 : 7)), cy + Math.sin(a) * (r - (major ? 11 : 7)));
    ctx.stroke();
    if (major && opt.labels) ctx.fillText(opt.labels(v), cx + Math.cos(a) * (r - 20), cy + Math.sin(a) * (r - 20));
  }
  ctx.font = 'bold 9px Arial, sans-serif';
  ctx.fillStyle = '#c9c4b4';
  ctx.fillText(opt.unit, cx, cy + r * 0.42);
  const a = at(opt.value);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx - Math.cos(a) * 8, cy - Math.sin(a) * 8); ctx.lineTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9)); ctx.stroke();
  ctx.fillStyle = '#f2a33a';
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, TAU); ctx.fill();
  glass(ctx, cx, cy, r);
}

function attitude(ctx, cx, cy, r, pitch, bank) {
  face(ctx, cx, cy, r);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 2, 0, TAU); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-bank);
  const off = Math.max(-r, Math.min(r, pitch * 160));
  ctx.fillStyle = '#3f86c8';
  ctx.fillRect(-r * 2, -r * 2 + off, r * 4, r * 2);
  ctx.fillStyle = '#8a5a2e';
  ctx.fillRect(-r * 2, off, r * 4, r * 2);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, off); ctx.lineTo(r, off); ctx.stroke();
  ctx.lineWidth = 1;
  for (const p of [-20, -10, 10, 20]) {
    const y = off - (p * Math.PI / 180) * 160;
    ctx.beginPath(); ctx.moveTo(-r * (Math.abs(p) === 10 ? 0.25 : 0.4), y); ctx.lineTo(r * (Math.abs(p) === 10 ? 0.25 : 0.4), y); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#f2a33a';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx - r * 0.55, cy); ctx.lineTo(cx - r * 0.18, cy); ctx.lineTo(cx - r * 0.1, cy + 6); ctx.moveTo(cx + r * 0.55, cy); ctx.lineTo(cx + r * 0.18, cy); ctx.lineTo(cx + r * 0.1, cy + 6); ctx.stroke();
  ctx.fillStyle = '#f2a33a';
  ctx.beginPath(); ctx.moveTo(cx, cy - r + 3); ctx.lineTo(cx - 5, cy - r + 11); ctx.lineTo(cx + 5, cy - r + 11); ctx.fill();
  glass(ctx, cx, cy, r);
}

export function drawPanel(ctx, d, hud) {
  const P = PANEL;
  // Rim: brushed dark metal with rivets, a lit top edge.
  const g = ctx.createLinearGradient(0, P.y, 0, P.y + P.h);
  g.addColorStop(0, '#4b4f55');
  g.addColorStop(0.08, '#2b2e33');
  g.addColorStop(1, '#16181b');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(P.x, P.y, P.w, P.h, 16);
  ctx.fill();
  ctx.strokeStyle = '#7d8187';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#8e9297';
  for (let k = 0; k < 14; k++) {
    ctx.beginPath(); ctx.arc(P.x + 14 + k * ((P.w - 28) / 13), P.y + 7, 1.8, 0, TAU); ctx.fill();
  }
  hud.rects.push({ id: 'panel', x: P.x, y: P.y, w: P.w, h: P.h });
  const cy = P.y + 64;
  const cxs = [0, 1, 2, 3, 4, 5].map((i) => P.x + 56 + i * 106.4);
  const win = d.window;
  dial(ctx, cxs[0], cy, P.r, {
    lo: 0, hi: 280, step: 20, every: 2, unit: 'KM/H', value: d.kmh,
    labels: (v) => `${v / 10}`,
    arcs: [{ from: 0, to: d.stallKmh, c: '#d8463c' }, { from: win[0], to: win[1], c: '#3fbf5a' }, { from: 250, to: 280, c: '#d8463c' }],
  });
  attitude(ctx, cxs[1], cy, P.r, d.pitch, d.bank);
  dial(ctx, cxs[2], cy, P.r, {
    lo: 0, hi: 40, step: 2.5, every: 4, unit: 'HEIGHT M', value: d.agl,
    labels: (v) => `${v}`,
    arcs: [{ from: d.band[0], to: d.band[1], c: '#3fbf5a' }, { from: 0, to: 1.2, c: '#d8463c' }],
  });
  dial(ctx, cxs[3], cy, P.r, {
    lo: -10, hi: 10, step: 1, every: 5, unit: 'CLIMB M/S', value: d.vs, a0: Math.PI * 0.75, a1: Math.PI * 2.25,
    labels: (v) => `${Math.abs(v)}`,
  });
  dial(ctx, cxs[4], cy, P.r, {
    lo: 0, hi: d.hopperCap, step: d.hopperCap / 10, every: 2, unit: `HOPPER ${d.loadName}`, value: d.litres,
    labels: (v) => `${Math.round(v / 100)}`,
    arcs: [{ from: 0, to: d.hopperCap * 0.12, c: '#e0a23a' }],
  });
  dial(ctx, cxs[5], cy, P.r, {
    lo: 0, hi: d.fuelCap, step: d.fuelCap / 8, every: 2, unit: 'FUEL L', value: d.fuel,
    labels: (v) => `${Math.round(v / 10) * 10}`,
    arcs: [{ from: 0, to: d.fuelCap * 0.2, c: '#d8463c' }],
  });
  return cxs;
}

export const TABS = ['STALL', 'GEAR', 'FLAP', 'HOPPER', 'FUEL', 'BOOM'];

// Warning tabs: lit red or amber when they matter, green when a switch is set. Gear, flap and boom
// tabs are buttons too, so the mouse alone can work them.
export function drawTabs(ctx, d, hud) {
  const w = 98, gap = 6, y = 626, h = 22;
  const x0 = PANEL.x + (PANEL.w - (TABS.length * w + (TABS.length - 1) * gap)) / 2;
  const state = {
    STALL: d.stallWarn ? 'red' : 'off',
    GEAR: d.gearDown ? 'off' : 'amber',
    FLAP: d.flaps ? 'green' : 'off',
    HOPPER: d.litres < d.hopperCap * 0.12 ? 'amber' : 'off',
    FUEL: d.fuel < d.fuelCap * 0.2 ? 'red' : 'off',
    BOOM: d.boomBent ? 'red' : d.boom ? 'green' : 'off',
  };
  const fill = { red: '#d63a30', amber: '#e39b26', green: '#2f9e4c', off: 'rgba(20,24,28,0.82)' };
  const text = { red: '#fff', amber: '#1a1206', green: '#f2fff2', off: '#7f868c' };
  TABS.forEach((t, i) => {
    const x = x0 + i * (w + gap);
    ctx.fillStyle = fill[state[t]];
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = text[state[t]];
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = t === 'GEAR' ? (d.gearDown ? 'GEAR DN' : 'GEAR UP') : t === 'FLAP' ? (d.flaps ? 'FLAP DN' : 'FLAP UP') : t === 'BOOM' ? (d.boomBent ? 'BOOM BENT' : d.boom ? 'BOOM ON' : 'BOOM OFF') : t;
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    hud.buttons.push({ id: `tab-${t}`, x, y, w, h });
  });
  hud.rects.push({ id: 'tabs', x: x0, y, w: TABS.length * w + (TABS.length - 1) * gap, h });
}

// The lightbar: where the swath is landing against the line, left to right, 1.5 m a lamp.
export function drawLightbar(ctx, offset, active, hud) {
  const n = 23, w = 15, gap = 3, y = 600, h = 16;
  const total = n * w + (n - 1) * gap;
  const x0 = 640 - total / 2;
  const lit = active ? Math.max(0, Math.min(n - 1, Math.round(n / 2 - 0.5 + offset / 1.5))) : -1;
  ctx.fillStyle = 'rgba(12,14,16,0.8)';
  ctx.beginPath(); ctx.roundRect(x0 - 8, y - 4, total + 16, h + 8, 6); ctx.fill();
  for (let i = 0; i < n; i++) {
    const mid = Math.abs(i - (n - 1) / 2);
    const on = active && (i === lit || (mid < 0.6 && lit === i));
    const col = mid < 0.6 ? '#33d36a' : mid < 4 ? '#f2c230' : '#e2483a';
    ctx.fillStyle = on ? col : i === lit ? col : 'rgba(255,255,255,0.08)';
    if (active && i === lit) ctx.fillStyle = col;
    else ctx.fillStyle = mid < 0.6 ? 'rgba(51,211,106,0.25)' : 'rgba(255,255,255,0.07)';
    ctx.beginPath(); ctx.roundRect(x0 + i * (w + gap), y, w, h, 3); ctx.fill();
  }
  hud.rects.push({ id: 'lightbar', x: x0 - 8, y: y - 4, w: total + 16, h: h + 8 });
}

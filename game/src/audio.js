// Sound, synthesised on the spot: the radial's drone rising with the throttle, the hiss of the
// spreader, the stall horn, a clank for a strike and a thump for the wheels. Nothing is loaded; the
// context starts on the first key or click, and M mutes it.

export function createAudio() {
  return { ctx: null, muted: false, nodes: null };
}

export function startAudio(a) {
  if (a.ctx || typeof AudioContext === 'undefined') return;
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = a.muted ? 0 : 0.5;
  master.connect(ctx.destination);
  const engine = ctx.createOscillator();
  engine.type = 'sawtooth';
  const engine2 = ctx.createOscillator();
  engine2.type = 'square';
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 420;
  const eg = ctx.createGain();
  eg.gain.value = 0;
  engine.connect(lp); engine2.connect(lp); lp.connect(eg); eg.connect(master);
  engine.start(); engine2.start();
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) >>> 0; data[i] = (seed / 4294967296) * 2 - 1; }
  const noise = ctx.createBufferSource();
  noise.buffer = buf; noise.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'highpass'; bp.frequency.value = 2400;
  const sg = ctx.createGain(); sg.gain.value = 0;
  noise.connect(bp); bp.connect(sg); sg.connect(master);
  noise.start();
  const horn = ctx.createOscillator();
  horn.type = 'square'; horn.frequency.value = 880;
  const hg = ctx.createGain(); hg.gain.value = 0;
  horn.connect(hg); hg.connect(master); horn.start();
  a.ctx = ctx;
  a.nodes = { master, engine, engine2, eg, sg, hg, lp };
}

export function setMuted(a, muted) {
  a.muted = muted;
  if (a.nodes) a.nodes.master.gain.value = muted ? 0 : 0.5;
}

export function updateAudio(a, s, active) {
  if (!a.nodes) return;
  const n = a.nodes;
  const t = a.ctx.currentTime;
  if (!active || !s) {
    n.eg.gain.setTargetAtTime(0, t, 0.2);
    n.sg.gain.setTargetAtTime(0, t, 0.1);
    n.hg.gain.setTargetAtTime(0, t, 0.05);
    return;
  }
  const thr = s.ac.throttle;
  const f = 38 + thr * 52 + s.ac.V * 0.25;
  n.engine.frequency.setTargetAtTime(f, t, 0.08);
  n.engine2.frequency.setTargetAtTime(f * 0.5, t, 0.08);
  n.lp.frequency.setTargetAtTime(300 + thr * 900, t, 0.1);
  n.eg.gain.setTargetAtTime(s.phase === 'done' ? 0 : 0.18 + thr * 0.22, t, 0.1);
  n.sg.gain.setTargetAtTime(s.hopper.lastOut > 0 ? 0.08 : 0, t, 0.08);
  n.hg.gain.setTargetAtTime(s.ac.stallWarn ? 0.06 : 0, t, 0.03);
}

export function blip(a, kind) {
  if (!a.ctx || a.muted) return;
  const ctx = a.ctx;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = kind === 'strike' ? 'square' : 'sine';
  o.frequency.setValueAtTime(kind === 'strike' ? 180 : kind === 'choice' ? 660 : 90, t);
  o.frequency.exponentialRampToValueAtTime(kind === 'strike' ? 60 : kind === 'choice' ? 990 : 50, t + 0.25);
  g.gain.setValueAtTime(kind === 'strike' ? 0.35 : 0.2, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(g); g.connect(a.nodes.master);
  o.start(t); o.stop(t + 0.32);
}

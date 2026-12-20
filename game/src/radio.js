// Pak Harun, crew chief at Batu Strip, on the radio. He loads the hopper, watches from the pad and
// says one line at a time about the thing that matters now - usually that she is lighter than she
// was a minute ago.

import { coverageStats } from './coverage.js';

export const CREW = { name: 'PAK HARUN', role: 'CREW CHIEF', pilot: 'RANI' };

function pct(v) { return `${Math.round(v * 100)}%`; }

export function radioLine(s) {
  const ac = s.ac;
  const full = s.hopper.loaded > 0 ? s.hopper.litres / Math.max(1, s.planned) : 0;
  const last = s.events[s.events.length - 1];
  if (s.phase === 'done') {
    if (s.crashed) return 'Rani! Rani, answer me. ... Crew is running out to you now.';
    return 'Engine off, Rani. Come and see what you laid.';
  }
  if (last && s.t - last.t < 4) {
    if (last.type === 'strike' && last.what === 'wire') return 'You took the wire! Boom is bent - she sprays one side heavy now.';
    if (last.type === 'strike') return `You clipped a ${last.what}. Feel her pull? That wing is not what it was.`;
    if (last.type === 'reload') return `${Math.round(last.litres)} litres in, fuel topped. Heavy again - long roll, Rani.`;
    if (last.type === 'landing' && !last.crash) return `${last.verdict.split(' - ')[0].toLowerCase().replace(/^./, (c) => c.toUpperCase())}. Roll her out straight.`;
  }
  if (s.phase === 'ground') return full > 0.8 ? 'Full hopper. She will want the whole strip - be patient with her.' : 'Lighter load today. She will jump off the ground.';
  if (s.phase === 'climbout') return 'Off you go. Gear and flaps clean, climb to the turn height.';
  if (s.phase === 'stopped') return 'Field is not finished. Say the word and I load her again.';
  if (s.phase === 'rollout') return 'Brakes gently. Keep her on the dirt.';
  if (s.phase === 'home') return s.hopper.litres < 1 ? 'Hopper dry. Bring her home light - she will float, so come in slow.' : 'Coming home with load aboard - heavy landing, keep the speed up.';
  if (ac.stallWarn) return 'Stall horn! Lower the nose, she is out of wing.';
  if (s.decision?.id === 'wire') return 'Wires ahead. Under keeps the swath - if you hold her down.';
  if (s.decision?.id === 'headland') return `Turn tight but keep the speed - she weighs ${Math.round(s.mass)} kg now.`;
  if (s.path?.kind === 'turn') {
    const tgtOn = s.path.points[s.pathIndex]?.onLine;
    if (tgtOn && ac.agl > s.kind.band[1]) return full < 0.5 ? 'She is ballooning - lighter now, ease the nose down!' : 'Too high, the swath goes thin. Down into the band.';
    if (tgtOn && ac.agl < s.kind.band[0]) return 'Too low! The fans do not meet - you are striping the crop.';
    if (tgtOn) {
      const st = coverageStats(s.cov);
      return full < 0.35 ? `Nearly empty - she floats. ${pct(st.share)} done, hold her down.` : full < 0.7 ? 'Half the load gone. Less nose to hold the band now.' : 'Good line. Heavy and steady - let her settle.';
    }
    return 'Climb out, turn, and come back down on the next line.';
  }
  return 'Batu Strip, standing by.';
}

// sound.js — tiny WebAudio synth: engine hum, ring chime, island fanfare,
// storm rumble. No audio files, everything is generated in code.

let ctx = null;
let engineOsc = null;
let engineGain = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
  } catch { ctx = null; }
  return ctx;
}

export function setEngine(throttle, flying) {
  if (!ctx || !engineOsc) return;
  engineOsc.frequency.value = 55 + throttle * 75;
  engineGain.gain.value = flying ? 0.035 + throttle * 0.03 : 0.0;
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

export function ringChime(order) {
  tone(620 + order * 90, 0.28, 'sine', 0.14);
  tone(930 + order * 90, 0.34, 'sine', 0.08, 0.05);
}

export function islandFanfare() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.13, i * 0.09));
}

export function medalSound() { tone(1319, 0.3, 'sine', 0.1); tone(1568, 0.36, 'sine', 0.08, 0.07); }

export function loseSound() {
  tone(220, 0.7, 'sawtooth', 0.1);
  tone(165, 0.9, 'sawtooth', 0.1, 0.18);
}

export function winSound() {
  [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.5, 'triangle', 0.12, i * 0.11));
}

// Synthesized WebAudio SFX — no assets, no network.
let ctx = null, muted = false;
export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(f0, f1, dur, type = 'square', vol = 0.12, delay = 0) {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.2, freq = 800, delay = 0) {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const len = Math.max(1, (c.sampleRate * dur) | 0);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(c.destination); src.start(t);
}
export const sfx = {
  select: () => tone(660, 880, 0.07, 'square', 0.06),
  move: () => tone(300, 420, 0.09, 'triangle', 0.08),
  punch: () => { noise(0.12, 0.25, 500); tone(160, 60, 0.16, 'sine', 0.25); },
  rail: () => { tone(1800, 200, 0.22, 'sawtooth', 0.10); noise(0.15, 0.10, 3000); },
  swap: () => { tone(400, 1400, 0.18, 'sine', 0.12); tone(1400, 400, 0.18, 'sine', 0.08, 0.05); },
  boom: () => { noise(0.45, 0.35, 400); tone(120, 35, 0.45, 'sine', 0.3); },
  crash: () => { noise(0.18, 0.28, 900); tone(220, 70, 0.2, 'square', 0.15); },
  fire: () => { tone(900, 150, 0.25, 'sawtooth', 0.12); noise(0.2, 0.15, 1200); },
  hurt: () => tone(320, 140, 0.15, 'square', 0.10),
  die: () => { tone(500, 60, 0.4, 'triangle', 0.16); noise(0.3, 0.15, 600); },
  turn: () => { tone(523, 523, 0.09, 'square', 0.07); tone(784, 784, 0.12, 'square', 0.07, 0.09); },
  win: () => [523,659,784,1046].forEach((f,i) => tone(f, f, 0.22, 'square', 0.09, i*0.13)),
  lose: () => [392,330,262,196].forEach((f,i) => tone(f, f*0.94, 0.3, 'triangle', 0.11, i*0.18)),
  upgrade: () => [659,880,1318].forEach((f,i) => tone(f, f, 0.18, 'sine', 0.10, i*0.09)),
};

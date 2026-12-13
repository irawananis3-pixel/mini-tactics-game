// Synthesised WebAudio sounds — no audio files, no network.
let ctx = null;
let muted = false;
let unlocked = false;

// Browsers block audio before a user gesture; stay silent until one happens
// (this also keeps headless screenshot runs free of console warnings).
if (typeof window !== "undefined") {
  const unlock = () => { unlocked = true; };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

export function setMuted(v) { muted = v; }
export function isMuted() { return muted; }

function ensure() {
  if (!unlocked) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, dur, type = "sine", gain = 0.12, slideTo = null, delay = 0) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.1, delay = 0) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const g = ctx.createGain(); g.gain.value = gain;
  const filter = ctx.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = 900;
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, "triangle", 0.06); },
  move() { noise(0.12, 0.04); tone(220, 0.1, "triangle", 0.04, 180); },
  sword() { noise(0.16, 0.12); tone(1400, 0.14, "sawtooth", 0.03, 300); },
  arrow() { tone(900, 0.18, "sine", 0.05, 240); noise(0.1, 0.03); },
  magic() { tone(520, 0.3, "sine", 0.09, 1180); tone(780, 0.3, "triangle", 0.05, 1560, 0.05); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, "sine", 0.07, null, i * 0.09)); },
  hurt() { tone(160, 0.16, "square", 0.06, 90); },
  miss() { noise(0.14, 0.05); tone(500, 0.12, "sine", 0.03, 900); },
  death() { tone(320, 0.5, "triangle", 0.1, 60); noise(0.3, 0.06, 0.05); },
  turn() { tone(440, 0.12, "triangle", 0.07); tone(587, 0.16, "triangle", 0.07, null, 0.1); },
  enemyTurn() { tone(392, 0.14, "triangle", 0.07); tone(311, 0.2, "triangle", 0.07, null, 0.11); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, "triangle", 0.09, null, i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, "triangle", 0.09, null, i * 0.16)); },
};

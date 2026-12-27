// Music + SFX synth for one variant. Everything is placed on the beat grid counted from t=0.
// Usage: node synth.mjs <variant> <out.wav>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const variant = process.argv[2] || 'landscape';
const outPath = process.argv[3] || path.join(here, `audio-${variant}.wav`);
const TL = JSON.parse(fs.readFileSync(path.join(here, '..', 'video', 'timeline.json'), 'utf8'));
const tl = TL.variants[variant];

const SR = 44100;
const N = Math.ceil(tl.duration * SR);
const beat = 60 / tl.bpm;
const TAU = Math.PI * 2;

// buses
const nonKickL = new Float32Array(N), nonKickR = new Float32Array(N);
const drumsL = new Float32Array(N), drumsR = new Float32Array(N);
const fxL = new Float32Array(N), fxR = new Float32Array(N);
const sendL = new Float32Array(N), sendR = new Float32Array(N);

// deterministic noise
let s = 0x9e3779b9;
const rnd = () => {
  s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
  return s / 4294967296;
};
const noise = new Float32Array(SR * 3);
for (let i = 0; i < noise.length; i++) noise[i] = rnd() * 2 - 1;

function add(busL, busR, i, v, pan = 0) {
  if (i < 0 || i >= N) return;
  const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  busL[i] += v * gl; busR[i] += v * gr;
}
function addSend(i, v, pan = 0) {
  if (i < 0 || i >= N) return;
  const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  sendL[i] += v * gl; sendR[i] += v * gr;
}
const env = (p, a, r, dur) => {
  if (p < 0 || p > dur + r) return 0;
  const at = a > 0 ? Math.min(1, p / a) : 1;
  const rel = p > dur ? Math.max(0, 1 - (p - dur) / r) : 1;
  return at * rel;
};

// ---------------- instruments ----------------
function kick(t, gain = 0.5) {
  const i0 = Math.round(t * SR);
  let ph = 0;
  for (let i = 0; i < 0.32 * SR; i++) {
    const p = i / SR;
    const f = 46 + 100 * Math.exp(-p / 0.032);
    ph += (TAU * f) / SR;
    const a = Math.exp(-p / 0.115) * Math.min(1, p / 0.002);
    let v = Math.sin(ph) * a + noise[i] * Math.exp(-p / 0.003) * 0.18;
    v *= gain;
    const idx = i0 + i;
    if (idx >= 0 && idx < N) { drumsL[idx] += v; drumsR[idx] += v; }
  }
}

function clap(t, gain = 0.16) {
  const i0 = Math.round(t * SR);
  for (let i = 0; i < 0.22 * SR; i++) {
    const p = i / SR;
    const n = noise[(i * 3 + 5000) % noise.length];
    const hp = n - 0.82 * noise[(i * 3 + 4999) % noise.length];
    let e = Math.exp(-p / 0.075);
    if (p < 0.03) e *= 0.55 + 0.45 * Math.abs(Math.sin(p * TAU * 70));
    let v = hp * e * gain + Math.sin(TAU * 185 * p) * Math.exp(-p / 0.035) * gain * 0.45;
    const idx = i0 + i;
    if (idx >= 0 && idx < N) { drumsL[idx] += v * 0.92; drumsR[idx] += v; sendL[idx] += v * 0.12; sendR[idx] += v * 0.12; }
  }
}

function hat(t, gain = 0.055, open = false, pan = 0.15) {
  const i0 = Math.round(t * SR);
  const dec = open ? 0.11 : 0.02;
  for (let i = 0; i < dec * 4 * SR; i++) {
    const p = i / SR;
    const k = (i * 7 + 9000) % noise.length;
    const n = noise[k] - 0.93 * noise[(k + 1) % noise.length];
    const v = n * Math.exp(-p / dec) * Math.min(1, p / 0.001) * gain;
    const idx = i0 + i;
    if (idx >= 0 && idx < N) { drumsL[idx] += v * (1 - pan) ; drumsR[idx] += v * (1 + pan); }
  }
}

function bass(t, dur, freq, gain = 0.24) {
  const i0 = Math.round(t * SR);
  const len = Math.round((dur + 0.05) * SR);
  for (let i = 0; i < len; i++) {
    const p = i / SR;
    if (t + p > tl.duration) break;
    const e = env(p, 0.008, 0.045, dur) * (0.55 + 0.45 * Math.exp(-p / 0.16));
    const x = TAU * freq * p;
    let v = Math.sin(x) + 0.42 * Math.sin(2 * x) + 0.2 * Math.sin(3 * x) + 0.1 * Math.sin(4 * x);
    v *= e * gain;
    const idx = i0 + i;
    if (idx >= 0 && idx < N) { nonKickL[idx] += v; nonKickR[idx] += v; }
  }
}

function pad(t, dur, freqs, gain = 0.05) {
  const i0 = Math.round(t * SR);
  const len = Math.round((dur + 0.7) * SR);
  for (let fi = 0; fi < freqs.length; fi++) {
    const f = freqs[fi];
    for (let d = -1; d <= 1; d++) {
      const ff = f * (1 + d * 0.005);
      const ph0 = rnd() * TAU;
      const pan = d * 0.4;
      for (let i = 0; i < len; i++) {
        const p = i / SR;
        if (t + p > tl.duration + 0.7) break;
        const e = env(p, 0.45, 0.65, dur);
        const x = TAU * ff * p + ph0;
        let v = Math.sin(x) + 0.3 * Math.sin(2 * x) + 0.14 * Math.sin(3 * x) + 0.05 * Math.sin(4 * x);
        v *= e * gain * (0.9 + 0.1 * Math.sin(TAU * 0.35 * p + ph0));
        const idx = i0 + i;
        if (idx >= 0 && idx < N) {
          nonKickL[idx] += v * Math.cos((pan + 1) * Math.PI / 4);
          nonKickR[idx] += v * Math.sin((pan + 1) * Math.PI / 4);
          sendL[idx] += v * 0.35 * Math.cos((pan + 1) * Math.PI / 4);
          sendR[idx] += v * 0.35 * Math.sin((pan + 1) * Math.PI / 4);
        }
      }
    }
  }
}

function pluck(t, freq, gain = 0.09, pan = 0, send = 0.35, dec = 0.11) {
  const i0 = Math.round(t * SR);
  const len = Math.round(Math.min(0.9, dec * 7) * SR);
  for (let i = 0; i < len; i++) {
    const p = i / SR;
    const e = Math.exp(-p / dec) * Math.min(1, p / 0.003);
    const x = TAU * freq * p;
    let v = Math.sin(x) + 0.3 * Math.sin(2 * x) + 0.12 * Math.sin(3 * x);
    v *= e * gain;
    const idx = i0 + i;
    if (idx >= 0 && idx < N) {
      add(nonKickL, nonKickR, idx, v, pan);
      addSend(idx, v * send, pan);
    }
  }
}

function lead(t, dur, freq, gain = 0.07, pan = 0) {
  const i0 = Math.round(t * SR);
  const len = Math.round((dur + 0.1) * SR);
  for (let i = 0; i < len; i++) {
    const p = i / SR;
    if (t + p > tl.duration) break;
    const e = env(p, 0.018, 0.09, dur);
    const vib = 1 + 0.0045 * Math.sin(TAU * 5.6 * p) * Math.min(1, p / 0.18);
    const x = TAU * freq * vib * p;
    let v = Math.sin(x) + 0.34 * Math.sin(3 * x) + 0.16 * Math.sin(5 * x) + 0.08 * Math.sin(2 * x);
    v *= e * gain;
    const idx = i0 + i;
    if (idx >= 0 && idx < N) { add(nonKickL, nonKickR, idx, v, pan); addSend(idx, v * 0.45, pan); }
  }
}

function bell(t, freq, gain = 0.18, pan = 0, send = 0.45, dec = 0.45, ratio = 3.01) {
  const i0 = Math.round(t * SR);
  const len = Math.round(Math.min(2.6, dec * 6) * SR);
  for (let i = 0; i < len; i++) {
    const p = i / SR;
    const e = Math.exp(-p / dec) * Math.min(1, p / 0.002);
    const mod = Math.sin(TAU * freq * ratio * p) * 1.1 * Math.exp(-p / (dec * 0.5));
    const v = Math.sin(TAU * freq * p + mod) * e * gain;
    const idx = i0 + i;
    if (idx >= 0 && idx < N) { add(fxL, fxR, idx, v, pan); addSend(idx, v * send, pan); }
  }
}

// band-passed noise sweep (whooshes, risers, pours)
function swoosh(t, dur, { f0 = 400, f1 = 2400, q = 1.1, gain = 0.1, pan = 0, attack = 0.2, release = 0.2, send = 0.25, curve = 'up' } = {}) {
  const i0 = Math.round(t * SR);
  const len = Math.round((dur + release) * SR);
  let lp = 0, bp = 0;
  for (let i = 0; i < len; i++) {
    const p = i / SR;
    if (t + p > tl.duration) break;
    const u = Math.min(1, p / dur);
    const f = curve === 'up' ? f0 * Math.pow(f1 / f0, u) : f0 * Math.pow(f1 / f0, Math.sin(u * Math.PI));
    const fc = 2 * Math.sin(Math.PI * f / SR);
    const n = noise[(i * 5 + 12000) % noise.length];
    // state variable bandpass
    const hp = n - lp - q * bp;
    bp += fc * hp;
    lp += fc * bp;
    let e;
    if (p < attack) e = Math.pow(p / attack, 1.6);
    else if (p <= dur) e = 1;
    else e = Math.max(0, 1 - (p - dur) / release);
    const v = bp * e * gain;
    const idx = i0 + i;
    if (idx >= 0 && idx < N) { add(fxL, fxR, idx, v, pan); addSend(idx, v * send, pan); }
  }
}

function subBoom(t, gain = 0.32, f0 = 140, f1 = 48, dec = 0.22) {
  const i0 = Math.round(t * SR);
  let ph = 0;
  for (let i = 0; i < dec * 5 * SR; i++) {
    const p = i / SR;
    const f = f1 + (f0 - f1) * Math.exp(-p / 0.05);
    ph += (TAU * f) / SR;
    const v = Math.sin(ph) * Math.exp(-p / dec) * Math.min(1, p / 0.002) * gain;
    const idx = i0 + i;
    if (idx >= 0 && idx < N) { fxL[idx] += v; fxR[idx] += v; }
  }
}

function tick(t, gain = 0.06, pan = 0, freq = 1700) {
  bell(t, freq, gain, pan, 0.15, 0.035, 1.5);
}

// crude pour: rising resonant tone + bubbly noise
function pour(t, dur, gain = 0.07, pan = 0) {
  const i0 = Math.round(t * SR);
  const len = Math.round((dur + 0.06) * SR);
  let ph = 0;
  for (let i = 0; i < len; i++) {
    const p = i / SR;
    const u = Math.min(1, p / dur);
    const f = 360 + 240 * u + 40 * Math.sin(TAU * 26 * p);
    ph += (TAU * f) / SR;
    const e = Math.sin(Math.PI * Math.min(1, p / (dur + 0.06))) * 0.9;
    const v = (Math.sin(ph) * 0.7 + noise[(i * 11 + 3000) % noise.length] * 0.3) * e * gain;
    const idx = i0 + i;
    if (idx >= 0 && idx < N) { add(fxL, fxR, idx, v, pan); addSend(idx, v * 0.3, pan); }
  }
}

// ---------------- music ----------------
const CH = {
  Am: { root: 55.0, tones: [220.0, 261.63, 329.63], arp: [220.0, 261.63, 329.63, 440.0, 329.63, 261.63] },
  F: { root: 43.65, tones: [174.61, 220.0, 261.63], arp: [174.61, 220.0, 261.63, 349.23, 261.63, 220.0] },
  C: { root: 65.41, tones: [261.63, 329.63, 392.0], arp: [261.63, 329.63, 392.0, 523.25, 392.0, 329.63] },
  G: { root: 49.0, tones: [196.0, 246.94, 293.66], arp: [196.0, 246.94, 293.66, 392.0, 293.66, 246.94] },
};
const LEAD = {
  Am: [[0, 69, 0.5], [0.5, 72, 0.25], [0.75, 76, 0.25], [1.0, 81, 0.5], [1.5, 79, 0.25], [1.75, 76, 0.25]],
  F: [[0, 69, 0.5], [0.5, 72, 0.25], [0.75, 74, 0.25], [1.0, 76, 0.5], [1.5, 74, 0.25], [1.75, 72, 0.25]],
  C: [[0, 67, 0.5], [0.5, 72, 0.25], [0.75, 76, 0.25], [1.0, 79, 0.5], [1.5, 76, 0.25], [1.75, 72, 0.25]],
  G: [[0, 74, 0.5], [0.5, 72, 0.25], [0.75, 69, 0.25], [1.0, 67, 0.5], [1.5, 69, 0.25], [1.75, 71, 0.25]],
};
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const kickTimes = [];

const bars = tl.music.bars;
for (let bi = 0; bi < bars.length; bi++) {
  const b = bars[bi];
  const next = bars[bi + 1];
  const barDur = b.final ? tl.duration - b.t : next ? next.t - b.t : 2;
  const ch = CH[b.chord];
  const isLast = b.final;

  // pad
  if (b.pad) pad(b.t, barDur + 0.15, [ch.root * 2, ...ch.tones], b.final ? 0.06 : 0.048);

  // drums
  if (b.kick) {
    for (let i = 0; i < Math.round(barDur / beat); i++) {
      const t = b.t + i * beat;
      if (t >= tl.duration - 0.01) break;
      kick(t, 0.5);
      kickTimes.push(t);
    }
  }
  if (b.clap) {
    for (let i = 0; i < Math.round(barDur / beat); i++) {
      if (i % 2 === 1) clap(b.t + i * beat, 0.14);
    }
  }
  if (b.hats) {
    const step = (b.hats === 16 ? beat / 4 : beat / 2);
    const count = Math.round(barDur / step);
    for (let i = 0; i < count; i++) {
      const t = b.t + i * step;
      if (t >= tl.duration - 0.01) break;
      const onBeat = Math.abs((t / beat) - Math.round(t / beat)) < 1e-6;
      const acc = onBeat ? 1.0 : 0.62;
      hat(t, 0.05 * acc, false, 0.15);
      if (b.hats === 16 && i % 4 === 2) hat(t, 0.045, true, -0.2);
    }
  }

  // bass
  if (b.bass) {
    const step = beat / 2;
    const count = Math.round(barDur / step);
    for (let i = 0; i < count; i++) {
      const t = b.t + i * step;
      if (t >= tl.duration - 0.01) break;
      const oct = i === 3 || i === 6 ? 2 : i === 7 ? 1.5 : 1;
      bass(t, step * 0.82, ch.root * oct, i % 2 === 0 ? 0.25 : 0.2);
    }
  }

  // arp
  if (b.arp) {
    const step = beat / 4;
    const count = Math.round(barDur / step);
    for (let i = 0; i < count; i++) {
      const t = b.t + i * step;
      if (t >= tl.duration - 0.02) break;
      const pat = isLast ? [ch.arp[3], ch.arp[2], ch.arp[1], ch.arp[0]] : ch.arp;
      const f = pat[i % pat.length];
      const onBeat = i % 4 === 0;
      let g = onBeat ? 0.1 : 0.07;
      if (b.lead) g *= 0.75;
      if (isLast) g = 0.085 * Math.max(0.35, 1 - i / (count * 1.15));
      const pan = (i % 2 === 0 ? -0.32 : 0.32) * (isLast ? 0.6 : 1);
      pluck(t, f, g, pan, isLast ? 0.6 : 0.35, isLast ? 0.2 : 0.1);
    }
  }

  // lead
  if (b.lead) {
    for (const [off, midi, dur] of LEAD[b.chord]) {
      lead(b.t + off, dur * 0.92, mtof(midi), 0.06, off < 1 ? -0.12 : 0.12);
    }
  }

  // final bar downbeat
  if (isLast) {
    subBoom(b.t, 0.3, 130, 50, 0.3);
    const spark = [880, 1318.5, 1046.5, 659.25];
    spark.forEach((f, i) => bell(b.t + i * 0.25, f, 0.065, i % 2 ? 0.3 : -0.3, 0.65, 0.5));
  }
  // punchline bar (no kick): gentle sub + shimmer
  if (!b.kick && !isLast && !b.final) {
    subBoom(b.t, 0.16, 95, 44, 0.35);
    [880, 1046.5, 1318.5, 1760].forEach((f, i) => bell(b.t + i * 0.25, f, 0.06, i % 2 ? 0.35 : -0.35, 0.7, 0.55));
  }
}

// ---------------- SFX from timeline ----------------
const PENTA = [880.0, 1046.5, 1174.66, 1318.5, 1567.98, 1760.0, 2093.0];
const sc = tl.scenes;

// splash sparkle
bell(0.08, 880, 0.07, -0.2, 0.6, 0.5);
bell(0.2, 1318.5, 0.055, 0.2, 0.6, 0.5);
// splash riser + zoom-out whoosh
swoosh(sc.splash[1] - 0.55, 0.5, { f0: 280, f1: 3200, q: 0.9, gain: 0.09, attack: 0.4, release: 0.05, curve: 'up' });
swoosh(sc.splash[1] - 0.28, 0.3, { f0: 500, f1: 1800, q: 0.9, gain: 0.12, attack: 0.1, release: 0.2, curve: 'arc' });
// phone slide-in
swoosh(sc.reveal[0], 0.32, { f0: 700, f1: 300, q: 1.2, gain: 0.08, attack: 0.08, release: 0.18, curve: 'down' });

// normal moves
tl.normal.moves.forEach((m, i) => {
  const pan = -0.15 + 0.1 * (i % 2);
  tick(m.tTap, 0.05, pan, 1600);
  pour(m.tPour, m.tArrive - m.tPour, 0.075, pan);
  if (m.completes) {
    const f = PENTA[(m.tubeColor + 2) % 5];
    bell(m.tArrive, f, 0.17, pan, 0.45, 0.42);
    bell(m.tArrive + 0.045, f * 1.5, 0.07, -pan, 0.5, 0.35);
  }
});

// hard mode: riser → stamp → roll ticks → badge ping → deal
swoosh(tl.hard.press - 0.5, 0.5, { f0: 160, f1: 1400, q: 0.8, gain: 0.13, attack: 0.45, release: 0.04, curve: 'up' });
subBoom(tl.hard.press, 0.5, 155, 42, 0.26);
swoosh(tl.hard.press, 0.3, { f0: 2600, f1: 500, q: 0.7, gain: 0.17, attack: 0.004, release: 0.3, curve: 'down' });
bell(tl.hard.press, 164.81, 0.14, 0, 0.5, 0.3, 2.0);
for (let i = 0; i < 8; i++) {
  const t = tl.hard.roll[0] + 0.03 + i * ((tl.hard.roll[1] - tl.hard.roll[0] - 0.06) / 7);
  tick(t, 0.035, 0, 1900 + i * 55);
}
bell(tl.hard.badge, 987.77, 0.13, 0.15, 0.5, 0.22, 2.4);
tl.hard.deal.forEach((t, i) => {
  const pan = (i - 4) * 0.08;
  if (i === tl.hard.deal.length - 1) {
    bell(t, 1318.5, 0.17, 0, 0.55, 0.4);
    bell(t + 0.05, 1760, 0.08, 0.2, 0.55, 0.35);
  } else {
    tick(t, 0.05, pan, 1100 + i * 40);
  }
});

// hard moves
tl.hard.moves.forEach((m, i) => {
  const pan = (m.from - 4) * 0.06;
  tick(m.tTap, 0.035, pan, 1700);
  pour(m.tPour, m.tArrive - m.tPour, 0.06, pan);
  if (m.completes) {
    const f = PENTA[(m.tubeColor + 1) % 7];
    const isFinal = m === tl.hard.moves[tl.hard.moves.length - 1];
    bell(m.tArrive, f, isFinal ? 0.15 : 0.12, pan, 0.5, 0.36);
    if (!isFinal) bell(m.tArrive + 0.04, f * 1.5, 0.045, -pan, 0.5, 0.28);
  }
});

// win
subBoom(tl.win.t, 0.3, 140, 55, 0.3);
swoosh(tl.win.t, 0.18, { f0: 1200, f1: 6000, q: 0.6, gain: 0.1, attack: 0.12, release: 0.55, curve: 'arc' });
[880, 1046.5, 1318.5, 1760].forEach((f, i) => bell(tl.win.t + i * 0.07, f, 0.19, i % 2 ? 0.3 : -0.3, 0.55, 0.65));
// confetti pops
for (let i = 0; i < 14; i++) {
  const t = tl.win.t + 0.04 + rnd() * 0.9;
  swoosh(t, 0.02, { f0: 2400 + rnd() * 2400, f1: 1800, q: 0.8, gain: 0.03, pan: rnd() * 1.4 - 0.7, attack: 0.004, release: 0.05, send: 0.2, curve: 'down' });
}
// modal + coin ticks
bell(tl.win.modal, 659.25, 0.085, -0.1, 0.5, 0.4);
bell(tl.win.modal + 0.07, 987.77, 0.07, 0.1, 0.5, 0.4);
for (let i = 0; i < 10; i++) {
  tick(tl.win.modal + 0.08 + i * 0.075, 0.03, 0.1, 1760 + i * 38);
}
// outro whoosh
swoosh(sc.outro[0] - 0.22, 0.25, { f0: 500, f1: 2600, q: 0.9, gain: 0.1, attack: 0.12, release: 0.2, curve: 'arc' });
// outro chime accent
bell(sc.outro[0] + 0.05, 1318.5, 0.07, -0.2, 0.6, 0.5);

// ---------------- sidechain + reverb + master ----------------
// duck non-kick bus on every kick
for (const tk of kickTimes) {
  const i0 = Math.round(tk * SR);
  const len = Math.round(0.32 * SR);
  for (let i = 0; i < len; i++) {
    const idx = i0 + i;
    if (idx >= N) break;
    const p = i / SR;
    const g = 1 - 0.42 * Math.exp(-p / 0.085) * Math.min(1, p / 0.004);
    nonKickL[idx] *= g; nonKickR[idx] *= g;
  }
}

function reverb(inL, inR) {
  const outL = new Float32Array(N), outR = new Float32Array(N);
  function process(input, output, combs, aps) {
    const acc = new Float32Array(N);
    for (const d of combs) {
      const buf = new Float32Array(d);
      let ptr = 0, damp = 0;
      for (let i = 0; i < N; i++) {
        const y = buf[ptr];
        damp = y * 0.55 + damp * 0.45;
        buf[ptr] = input[i] + damp * 0.8;
        ptr = (ptr + 1) % d;
        acc[i] += y * 0.25;
      }
    }
    let cur = acc;
    for (const d of aps) {
      const buf = new Float32Array(d);
      const next = new Float32Array(N);
      let ptr = 0;
      for (let i = 0; i < N; i++) {
        const b = buf[ptr];
        const y = -cur[i] + b;
        buf[ptr] = cur[i] + b * 0.5;
        ptr = (ptr + 1) % d;
        next[i] = y;
      }
      cur = next;
    }
    output.set(cur);
  }
  process(inL, outL, [1557, 1617, 1491, 1422], [225, 556]);
  process(inR, outR, [1580, 1640, 1514, 1445], [248, 579]);
  return [outL, outR];
}
const [wetL, wetR] = reverb(sendL, sendR);
const WET = 0.9;

const L = new Float32Array(N), R = new Float32Array(N);
let peak = 0;
for (let i = 0; i < N; i++) {
  L[i] = nonKickL[i] + drumsL[i] + fxL[i] + wetL[i] * WET;
  R[i] = nonKickR[i] + drumsR[i] + fxR[i] + wetR[i] * WET;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const gain = 0.9 / peak;
const fadeOut = 0.32;
const fadeIn = 0.015;
for (let i = 0; i < N; i++) {
  const t = i / SR;
  let g = gain;
  if (t < fadeIn) g *= t / fadeIn;
  const rem = tl.duration - t;
  if (rem < fadeOut) g *= Math.pow(Math.max(0, rem / fadeOut), 1.4);
  L[i] = Math.tanh(L[i] * g * 1.05) / 1.05;
  R[i] = Math.tanh(R[i] * g * 1.05) / 1.05;
}

// WAV write (16-bit stereo)
const out = Buffer.alloc(44 + N * 4);
out.write('RIFF', 0); out.writeUInt32LE(36 + N * 4, 4); out.write('WAVE', 8);
out.write('fmt ', 12); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22);
out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34);
out.write('data', 36); out.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  out.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4);
  out.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4);
}
fs.writeFileSync(outPath, out);
console.log(`wrote ${outPath} (${tl.duration}s, peak before norm ${peak.toFixed(3)}, kicks ${kickTimes.length})`);

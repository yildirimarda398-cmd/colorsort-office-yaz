// Renk Sıralama — tüm ses efektlerini sentezleyip assets/sounds/ altına 16-bit mono WAV
// olarak yazar. Kullanım: `node scripts/generate-sounds.js`
//
// Tasarım ilkeleri:
// - Anti-aliasing: yalnızca sinüs tabanlı kısmi tonlar (toplamsal sentez) ve tek kutuplu
//   düşük geçiren filtreyle yumuşatılmış gürültü kullanılır; testere/kare dalga yoktur.
//   En yüksek kısmi bileşen bile Nyquist'in çok altında kalır (< 6 kHz).
// - Her nota/katman kendi yumuşak attack (smoothstep) + üstel decay + release zarfına sahiptir;
//   dosya başı/sonu ayrıca fade-in/fade-out ile sıfıra indirilir → tık/patlama olmaz.
// - DC bileşeni çıkarılır, tepe seviyesi hedef dBFS'e normalize edilir; her efekt için hem
//   tepe hem RMS değerleri loglanır. efekt başına son ses dengesi soundService.ts'teki
//   SOUND_VOLUME gain tablosundadır.
// - Deterministik PRNG: her çalıştırmada aynı dosyalar üretilir.

const fs = require('fs');
const path = require('path');

const SR = 44100;
const TAU = Math.PI * 2;
const OUT_DIR = path.join(__dirname, '..', 'assets', 'sounds');

// ---------------------------------------------------------------- yardımcılar

function makeBuffer(durSec) {
  return new Float64Array(Math.ceil(durSec * SR));
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smoothstep = (x) => {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
};

/** Tek kutuplu düşük geçiren filtre (yerinde). passes > 1 ise daha dik sönüm. */
function lowpass(buf, fc, passes = 1) {
  const a = 1 - Math.exp((-TAU * fc) / SR);
  for (let p = 0; p < passes; p++) {
    let y = 0;
    for (let i = 0; i < buf.length; i++) {
      y += a * (buf[i] - y);
      buf[i] = y;
    }
  }
}

/** Tek kutuplu yüksek geçiren filtre (yerinde): x - lowpass(x). */
function highpass(buf, fc) {
  const a = 1 - Math.exp((-TAU * fc) / SR);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += a * (buf[i] - y);
    buf[i] -= y;
  }
}

/**
 * Toplamsal (sinüs kısmi) nota ekler.
 * partials: [frekans çarpanı, genlik, decay tau çarpanı]
 * Glide üstel ve tek yönlüdür: freq → freqEnd.
 */
function addNote(
  buf,
  {
    start = 0,
    dur,
    freq,
    freqEnd = freq,
    amp = 1,
    attack = 0.004,
    release = 0.012,
    tau = 0.1,
    partials = [[1, 1, 1]],
  }
) {
  const i0 = Math.floor(start * SR);
  const n = Math.floor(dur * SR);
  const phases = new Float64Array(partials.length);
  const glide = Math.log(freqEnd / freq);
  for (let i = 0; i < n && i0 + i < buf.length; i++) {
    const t = i / SR;
    const u = t / dur;
    const f = freq * Math.exp(glide * u);
    let s = 0;
    for (let p = 0; p < partials.length; p++) {
      const [mult, pAmp, tauMul] = partials[p];
      phases[p] += (TAU * f * mult) / SR;
      s += pAmp * Math.exp(-t / (tau * tauMul)) * Math.sin(phases[p]);
    }
    const att = smoothstep(t / attack);
    const rel = smoothstep((dur - t) / release);
    buf[i0 + i] += amp * att * rel * s;
  }
}

/** Kısa gürültü patlaması (filtrelenmiş, üstel sönümlü) — tık/doku katmanı için. */
function addNoiseBurst(buf, { start = 0, dur, amp = 0.1, tau, seed = 1, lowpassHz = 3000 }) {
  const noise = makeBuffer(dur);
  const rand = mulberry32(seed);
  for (let i = 0; i < noise.length; i++) noise[i] = rand() * 2 - 1;
  lowpass(noise, lowpassHz, 2);
  const i0 = Math.floor(start * SR);
  for (let i = 0; i < noise.length && i0 + i < buf.length; i++) {
    const t = i / SR;
    const env = smoothstep(t / 0.0015) * Math.exp(-t / tau) * smoothstep((dur - t) / 0.006);
    buf[i0 + i] += amp * env * noise[i];
  }
}

/** Yumuşak, filtrelenmiş gürültü katmanı (akış / swish dokusu). */
function addNoiseBed(buf, { start = 0, dur, amp = 0.2, seed = 1, lowpassHz = 1800, highpassHz = 300, attack = 0.03, release = 0.15, tremoloHz = 0, tremoloDepth = 0 }) {
  const noise = makeBuffer(dur);
  const rand = mulberry32(seed);
  for (let i = 0; i < noise.length; i++) noise[i] = rand() * 2 - 1;
  lowpass(noise, lowpassHz, 2);
  if (highpassHz > 0) highpass(noise, highpassHz);
  const i0 = Math.floor(start * SR);
  for (let i = 0; i < noise.length && i0 + i < buf.length; i++) {
    const t = i / SR;
    const env = smoothstep(t / attack) * smoothstep((dur - t) / release);
    const trem = tremoloDepth > 0 ? 1 - tremoloDepth * 0.5 * (1 - Math.cos(TAU * tremoloHz * t)) : 1;
    buf[i0 + i] += amp * env * trem * noise[i];
  }
}

/** Baloncuk: yükselen perdeli, sinüs kareli (sin² pencere) çok kısa ton. */
function addBubble(buf, { start, f0, rise = 1.5, dur = 0.06, amp = 0.25, partial2 = 0.12 }) {
  const i0 = Math.floor(start * SR);
  const n = Math.floor(dur * SR);
  let phase = 0;
  let phase2 = 0;
  const k = Math.log(rise);
  for (let i = 0; i < n && i0 + i < buf.length; i++) {
    const u = i / n;
    const f = f0 * Math.exp(k * u);
    phase += (TAU * f) / SR;
    phase2 += (TAU * f * 2) / SR;
    const env = Math.pow(Math.sin(Math.PI * u), 2);
    buf[i0 + i] += amp * env * (Math.sin(phase) + partial2 * Math.sin(phase2) * Math.exp(-u * 4));
  }
}

/** Kenar fade'leri (baş/son) uygulayıp DC'yi temizler. */
function finishEnvelope(buf, fadeInMs, fadeOutMs) {
  const n = buf.length;
  const fi = Math.max(1, Math.floor((fadeInMs / 1000) * SR));
  const fo = Math.max(1, Math.floor((fadeOutMs / 1000) * SR));
  // DC bileşeni
  let mean = 0;
  for (let i = 0; i < n; i++) mean += buf[i];
  mean /= n;
  for (let i = 0; i < n; i++) buf[i] -= mean;
  // Fade'ler
  for (let i = 0; i < Math.min(fi, n); i++) buf[i] *= smoothstep(i / fi);
  for (let i = 0; i < Math.min(fo, n); i++) buf[n - 1 - i] *= smoothstep(i / fo);
}

/** Tepe seviyesini hedef dBFS'e normalize eder, istatistik döner. */
function normalizePeak(buf, peakDb) {
  let peak = 0;
  for (let i = 0; i < buf.length; i++) {
    const a = Math.abs(buf[i]);
    if (a > peak) peak = a;
  }
  const gain = peak > 0 ? Math.pow(10, peakDb / 20) / peak : 0;
  let sumSq = 0;
  for (let i = 0; i < buf.length; i++) {
    buf[i] *= gain;
    sumSq += buf[i] * buf[i];
  }
  const rms = Math.sqrt(sumSq / buf.length);
  return {
    peakDb: 20 * Math.log10(peak * gain || 1e-9),
    rmsDb: 20 * Math.log10(rms || 1e-9),
    gain,
  };
}

function writeWav(fileName, samples) {
  const n = samples.length;
  const buffer = Buffer.alloc(44 + n * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + n * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // fmt chunk size
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(SR, 24);
  buffer.writeUInt32LE(SR * 2, 28); // byte rate
  buffer.writeUInt16LE(2, 32); // block align
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write('data', 36);
  buffer.writeUInt32LE(n * 2, 40);
  let clipped = 0;
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    if (s !== samples[i]) clipped++;
    buffer.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  const outPath = path.join(OUT_DIR, fileName);
  fs.writeFileSync(outPath, buffer);
  return { outPath, bytes: buffer.length, clipped };
}

function finalize(fileName, buf, { peakDb, fadeInMs = 2, fadeOutMs = 24 }) {
  finishEnvelope(buf, fadeInMs, fadeOutMs);
  const stats = normalizePeak(buf, peakDb);
  const { outPath, bytes, clipped } = writeWav(fileName, buf);
  const ms = ((buf.length / SR) * 1000).toFixed(0);
  console.log(
    `${fileName.padEnd(11)} ${ms.padStart(4)}ms  peak ${stats.peakDb.toFixed(1)} dBFS  rms ${stats.rmsDb.toFixed(1)} dBFS  ${bytes}B  clipped=${clipped}`
  );
  return { outPath, peakDb: stats.peakDb, rmsDb: stats.rmsDb, clipped };
}

// ---------------------------------------------------------------- efektler

const results = [];

// 1) TAP — tüp seçme: yumuşak cam/ahşap tık.
//    Kısa temel + oktav kısmi + hafif gövde + çok kısık "tik" gürültüsü.
{
  const dur = 0.095;
  const buf = makeBuffer(dur);
  addNote(buf, {
    dur,
    freq: 700,
    freqEnd: 660,
    amp: 0.72,
    attack: 0.002,
    release: 0.02,
    tau: 0.022,
    partials: [
      [1, 1, 1],
      [2.01, 0.26, 0.55],
      [4.06, 0.07, 0.3],
    ],
  });
  addNote(buf, { dur, freq: 350, amp: 0.26, attack: 0.004, tau: 0.04, partials: [[1, 1, 1]] });
  addNoiseBurst(buf, { dur: 0.012, amp: 0.09, tau: 0.004, seed: 11, lowpassHz: 3000 });
  lowpass(buf, 5200, 1);
  results.push(finalize('tap.wav', buf, { peakDb: -7, fadeInMs: 1, fadeOutMs: 18 }));
}

// 2) POUR — sıvı dökme/akış: kısa (~190 ms) yumuşak akış dokusu + 3 hafif baloncuk.
//    Tek sesli kullanım için kuyruk ince tutuldu: hızlı ardışık hamlelerde üst üste binip
//    yormaz; son 35 ms temiz fade-out ile sıfıra iner.
{
  const dur = 0.19;
  const buf = makeBuffer(dur);
  addNoiseBed(buf, {
    start: 0.0,
    dur: 0.165,
    amp: 0.3,
    seed: 23,
    lowpassHz: 1600,
    highpassHz: 340,
    attack: 0.022,
    release: 0.085,
    tremoloHz: 14,
    tremoloDepth: 0.22,
  });
  const bubbles = [
    { start: 0.012, f0: 820, rise: 1.55, dur: 0.05, amp: 0.3 },
    { start: 0.06, f0: 1010, rise: 1.45, dur: 0.04, amp: 0.21 },
    { start: 0.104, f0: 700, rise: 1.65, dur: 0.055, amp: 0.23 },
  ];
  for (const b of bubbles) addBubble(buf, b);
  lowpass(buf, 4400, 1);
  results.push(finalize('pour.wav', buf, { peakDb: -8.5, fadeInMs: 4, fadeOutMs: 35 }));
}

// 3) MOVE — geçerli hamle: nazik marimba "pop" (C5 + yumuşak alt gövde).
{
  const dur = 0.34;
  const buf = makeBuffer(dur);
  addNote(buf, {
    dur: 0.32,
    freq: 523.25,
    amp: 0.78,
    attack: 0.003,
    release: 0.03,
    tau: 0.085,
    partials: [
      [1, 1, 1],
      [3.93, 0.2, 0.35], // marimba karakteristik 4. kısmi
      [9.2, 0.035, 0.15],
    ],
  });
  addNote(buf, { dur: 0.13, freq: 196, amp: 0.34, attack: 0.003, tau: 0.022, partials: [[1, 1, 1]] });
  lowpass(buf, 6000, 1);
  results.push(finalize('move.wav', buf, { peakDb: -8, fadeInMs: 1, fadeOutMs: 22 }));
}

// 4) INVALID — geçersiz hamle: çok yumuşak, alçak çift "tok" (rahatsız etmeyen düşük tını).
{
  const dur = 0.26;
  const buf = makeBuffer(dur);
  addNote(buf, {
    start: 0,
    dur: 0.13,
    freq: 168,
    freqEnd: 158,
    amp: 0.66,
    attack: 0.009,
    release: 0.02,
    tau: 0.05,
    partials: [
      [1, 1, 1],
      [2, 0.12, 0.5],
    ],
  });
  addNote(buf, {
    start: 0.098,
    dur: 0.155,
    freq: 142,
    freqEnd: 130,
    amp: 0.52,
    attack: 0.011,
    release: 0.03,
    tau: 0.06,
    partials: [
      [1, 1, 1],
      [2, 0.1, 0.5],
    ],
  });
  lowpass(buf, 520, 2);
  results.push(finalize('invalid.wav', buf, { peakDb: -9.5, fadeInMs: 3, fadeOutMs: 30 }));
}

// 5) UNDO — geri alma: kısa, yumuşak "geri çekme" (alçalan perde + hafif swish).
{
  const dur = 0.27;
  const buf = makeBuffer(dur);
  addNote(buf, {
    dur: 0.24,
    freq: 660,
    freqEnd: 370,
    amp: 0.62,
    attack: 0.01,
    release: 0.04,
    tau: 0.16,
    partials: [
      [1, 1, 1],
      [3, 0.16, 0.6], // hafif üçgen tını (tek harmonik)
      [5, 0.05, 0.4],
    ],
  });
  addNoiseBed(buf, {
    start: 0,
    dur: 0.2,
    amp: 0.2,
    seed: 37,
    lowpassHz: 2400,
    highpassHz: 500,
    attack: 0.05,
    release: 0.13,
  });
  lowpass(buf, 4200, 1);
  results.push(finalize('undo.wav', buf, { peakDb: -8, fadeInMs: 3, fadeOutMs: 30 }));
}

// 6) WIN — bölüm kazanma: kısa, temiz çan akoru (C5-E5-G5-C6 arpej).
{
  const dur = 1.3;
  const buf = makeBuffer(dur);
  const bell = (start, freq, amp, tau) =>
    addNote(buf, {
      start,
      dur: Math.min(dur - start - 0.01, tau * 6),
      freq,
      amp,
      attack: 0.004,
      release: 0.06,
      tau,
      partials: [
        [1, 1, 1],
        [2.0, 0.3, 0.6],
        [3.0, 0.1, 0.4],
        [4.2, 0.045, 0.25],
      ],
    });
  bell(0.0, 523.25, 0.6, 0.26); // C5
  bell(0.09, 659.25, 0.66, 0.27); // E5
  bell(0.18, 783.99, 0.7, 0.3); // G5
  bell(0.3, 1046.5, 0.95, 0.34); // C6 (son vurgu)
  lowpass(buf, 8000, 1);
  results.push(finalize('win.wav', buf, { peakDb: -4.5, fadeInMs: 3, fadeOutMs: 80 }));
}

// 7) LOSE — kaybettin: ağır olmayan, kısa alçalan üçlü (A4 → F4 → D4).
{
  const dur = 0.7;
  const buf = makeBuffer(dur);
  const step = (start, freq, amp, tau, noteDur) =>
    addNote(buf, {
      start,
      dur: noteDur,
      freq,
      amp,
      attack: 0.012,
      release: 0.05,
      tau,
      partials: [
        [1, 1, 1],
        [2, 0.15, 0.5],
      ],
    });
  step(0.0, 440.0, 0.58, 0.1, 0.3); // A4
  step(0.125, 349.23, 0.56, 0.11, 0.3); // F4
  step(0.25, 293.66, 0.6, 0.16, 0.44); // D4
  lowpass(buf, 2200, 2);
  results.push(finalize('lose.wav', buf, { peakDb: -7.5, fadeInMs: 4, fadeOutMs: 40 }));
}

console.log(`\n${results.length} ses dosyası ${OUT_DIR} içine yazıldı.`);

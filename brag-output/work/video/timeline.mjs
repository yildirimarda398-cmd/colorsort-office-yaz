// Builds timeline.json: every time an event happens in both video variants.
// Single source of truth for the renderer (index.html/app.js) and the audio synth.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const levels = JSON.parse(fs.readFileSync(path.join(here, 'levels.json'), 'utf8'));

const isComplete = (t) => t.length === 4 && t.every((c) => c === t[0]);

function scheduleMoves(board, moves, { t0, step, td, arr }) {
  // Replays the moves exactly like GameScreen.onTubePress → pour().
  let tubes = board.map((t) => [...t]);
  return moves.map((m, k) => {
    const tTap = +(t0 + step * k).toFixed(4);
    const tPour = +(tTap + td).toFixed(4);
    const tArrive = +(tTap + arr).toFixed(4);
    const src = tubes[m.from];
    const dst = tubes[m.to];
    const color = src[src.length - 1];
    const moved = [];
    const s = [...src];
    const d = [...dst];
    while (s.length > 0 && s[s.length - 1] === color && d.length < 4) {
      s.pop();
      d.push(color);
      moved.push(color);
    }
    const before = { src: [...src], dst: [...dst] };
    tubes = tubes.map((t, i) => (i === m.from ? s : i === m.to ? d : t));
    return {
      k,
      from: m.from,
      to: m.to,
      colorIdx: color,
      units: moved.length,
      tTap,
      tPour,
      tArrive,
      before,
      completes: isComplete(tubes[m.to]),
      completedTube: isComplete(tubes[m.to]) ? m.to : null,
      tubeColor: isComplete(tubes[m.to]) ? tubes[m.to][0] : null,
      lockedAtStart: tubes.map((t) => isComplete(t)),
    };
  });
}

function build(common, v) {
  const normalMoves = scheduleMoves(levels.normal.tubes, levels.normal.moves, v.normal);
  const hardMoves = scheduleMoves(
    levels.hard.tubes,
    levels.hard.moves.map((m) => ({ from: m.from, to: m.to })),
    v.hard
  );
  const tWin = hardMoves[hardMoves.length - 1].tArrive;
  const tModal = +(tWin + 0.48).toFixed(4);
  const deal = [];
  for (let i = 0; i < 8; i++) deal.push(+(v.dealStart + i * v.dealStep).toFixed(4));
  deal.push(v.extraTube); // the hard-mode extra empty tube
  return {
    variant: v.name,
    width: v.width,
    height: v.height,
    fps: 30,
    duration: v.duration,
    bpm: 120,
    layout: v.name,
    scenes: v.scenes,
    phone: v.phone,
    text: v.text,
    normal: { t0: v.normal.t0, steps: v.normal.step, td: v.normal.td, arr: v.normal.arr, moves: normalMoves },
    hard: {
      press: v.press,
      roll: v.roll,
      badge: v.badge,
      boardOut: v.boardOut,
      deal,
      extraTube: v.extraTube,
      moves: hardMoves,
    },
    win: { t: tWin, modal: tModal, coinsFrom: 120, coinsTo: 143, coins: 23, pointBase: 28, pointBonus: 5, pointTotal: 33, countDur: 0.85 },
    outro: v.outro,
    music: v.music,
  };
}

// ---------------- LANDSCAPE 1920×1080 · 20.0 s ----------------
const landscape = build(
  {},
  {
    name: 'landscape',
    width: 1920,
    height: 1080,
    duration: 20.0,
    scenes: {
      splash: [0, 2.0],
      reveal: [2.0, 5.5],
      hard: [5.5, 9.5],
      solve: [9.5, 14.5],
      win: [14.5, 17.5],
      outro: [17.5, 20.0],
    },
    phone: { cx: 1410, top: 90, w: 430, h: 900, scale: 1, inAt: 2.0, inDur: 0.5, zoom: [9.5, 9.95, 1.0, 1.04], zoomOut: [14.23, 14.7] },
    text: {
      splash: { iconIn: 0.05, titleIn: 0.28, subIn: 0.46, out: [1.7, 2.0] },
      reveal: {
        kicker: [2.05, 5.25],
        h1: [2.08, 5.28],
        sub1: [2.38, 5.26],
        sub2: [2.5, 5.24],
        chip: [2.65, 5.22],
      },
      hard: {
        kicker: [5.58, 9.25],
        h1: [5.62, 9.28],
        line2: [6.0, 9.26],
        line3: [6.6, 9.24],
        card1: [7.05, 9.2],
        card2: [7.35, 9.18],
      },
      solve: {
        kicker: [9.58, 14.25],
        h1a: [9.62, 14.28],
        h1b: [9.74, 14.26],
        sub: [10.1, 14.24],
        counter: [9.8, 14.2],
      },
      win: {
        kicker: [14.6, 17.3],
        h1: [14.7, 17.35],
        line2: [15.25, 17.32],
        line3: [15.95, 17.3],
      },
      outro: { iconIn: 17.55, titleIn: 17.68, subIn: 17.8, taglineIn: 17.92, themesIn: 18.05, fadeOut: [19.6, 20.0] },
    },
    normal: { t0: 2.5, step: 0.5, td: 0.06, arr: 0.25 },
    press: 6.0,
    roll: [6.0, 6.5],
    badge: 6.2,
    boardOut: [5.98, 6.22],
    dealStart: 6.22,
    dealStep: 0.06,
    extraTube: 7.0,
    hard: { t0: 7.875, step: 0.375, td: 0.06, arr: 0.25 },
    outro: {},
    music: {
      bars: [
        { t: 0, chord: 'Am', kick: false, hats: 0, clap: false, bass: false, arp: true, lead: false, pad: true },
        { t: 2, chord: 'Am', kick: true, hats: 8, clap: false, bass: true, arp: true, lead: false, pad: true },
        { t: 4, chord: 'F', kick: true, hats: 8, clap: false, bass: true, arp: true, lead: false, pad: true },
        { t: 6, chord: 'C', kick: true, hats: 8, clap: true, bass: true, arp: true, lead: false, pad: true },
        { t: 8, chord: 'G', kick: true, hats: 16, clap: true, bass: true, arp: true, lead: false, pad: true },
        { t: 10, chord: 'Am', kick: true, hats: 16, clap: true, bass: true, arp: true, lead: true, pad: true },
        { t: 12, chord: 'F', kick: true, hats: 16, clap: true, bass: true, arp: true, lead: true, pad: true },
        { t: 14, chord: 'G', kick: true, hats: 16, clap: true, bass: true, arp: true, lead: true, pad: true },
        { t: 16, chord: 'F', kick: false, hats: 0, clap: false, bass: false, arp: true, lead: false, pad: true },
        { t: 18, chord: 'Am', kick: false, hats: 0, clap: false, bass: false, arp: true, lead: false, pad: true, final: true },
      ],
    },
  }
);

// ---------------- VERTICAL 1080×1920 · 15.0 s ----------------
const vertical = build(
  {},
  {
    name: 'vertical',
    width: 1080,
    height: 1920,
    duration: 15.0,
    scenes: {
      splash: [0, 1.5],
      reveal: [1.5, 4.5],
      hard: [4.5, 7.5],
      solve: [7.5, 10.0],
      win: [10.0, 12.5],
      outro: [12.5, 15.0],
    },
    phone: { cx: 540, top: 505, w: 430, h: 880, scale: 1.04, inAt: 1.5, inDur: 0.4, zoom: [7.5, 7.9, 1.0, 1.04], zoomOut: [10.43, 10.85] },
    text: {
      splash: { iconIn: 0.03, titleIn: 0.16, subIn: 0.3, out: [1.25, 1.5] },
      reveal: {
        kicker: [1.58, 4.3],
        h1: [1.6, 4.32],
        sub1: [1.85, 4.3],
        sub2: [1.95, 4.28],
        chip: [2.0, 4.28],
      },
      hard: {
        kicker: [4.58, 7.3],
        h1: [4.62, 7.33],
        line2: [5.0, 7.3],
        line3: [5.45, 7.28],
        card1: null,
        card2: null,
      },
      solve: {
        kicker: [7.58, 10.1],
        h1a: [7.62, 10.12],
        h1b: [7.72, 10.1],
        sub: null,
        counter: [7.8, 10.05],
      },
      win: {
        kicker: [10.2, 12.35],
        h1: [10.3, 12.4],
        line2: [10.75, 12.38],
        line3: [11.05, 12.36],
      },
      outro: { iconIn: 12.55, titleIn: 12.66, subIn: 12.78, taglineIn: 12.9, themesIn: 13.02, fadeOut: [14.6, 15.0] },
    },
    normal: { t0: 2.0, step: 0.375, td: 0.05, arr: 0.25 },
    press: 5.0,
    roll: [5.0, 5.4],
    badge: 5.15,
    boardOut: [4.98, 5.14],
    dealStart: 5.15,
    dealStep: 0.055,
    extraTube: 5.75,
    hard: { t0: 6.0, step: 0.25, td: 0.04, arr: 0.2 },
    outro: {},
    music: {
      bars: [
        { t: 0, chord: 'Am', kick: false, hats: 0, clap: false, bass: false, arp: true, lead: false, pad: true },
        { t: 2, chord: 'Am', kick: true, hats: 8, clap: false, bass: true, arp: true, lead: false, pad: true },
        { t: 4, chord: 'F', kick: true, hats: 8, clap: true, bass: true, arp: true, lead: false, pad: true },
        { t: 6, chord: 'C', kick: true, hats: 16, clap: true, bass: true, arp: true, lead: false, pad: true },
        { t: 8, chord: 'G', kick: true, hats: 16, clap: true, bass: true, arp: true, lead: true, pad: true },
        { t: 10, chord: 'F', kick: true, hats: 8, clap: true, bass: true, arp: true, lead: false, pad: true },
        { t: 12, chord: 'Am', kick: false, hats: 0, clap: false, bass: false, arp: true, lead: false, pad: true, final: true },
      ],
    },
  }
);

const payload = {
  boards: { normal: levels.normal.tubes, hard: levels.hard.tubes },
  variants: { landscape, vertical },
};
fs.writeFileSync(path.join(here, 'timeline.json'), JSON.stringify(payload, null, 2));

for (const tl of [landscape, vertical]) {
  console.log(`\n== ${tl.variant} == ${tl.duration}s ${tl.width}x${tl.height}`);
  console.log(' normal moves:', tl.normal.moves.map((m) => `${m.tTap}${m.completes ? '✔t' + m.completedTube : ''}`).join(' '));
  console.log(' deal:', tl.hard.deal.join(' '));
  console.log(' hard moves:', tl.hard.moves.map((m) => `${m.tTap}→${m.tArrive}${m.completes ? '✔t' + m.completedTube + '(c' + m.tubeColor + ')' : ''}`).join(' '));
  const comps = tl.hard.moves.filter((m) => m.completes);
  console.log(' hard completions:', comps.length, comps.map((m) => m.tArrive).join(' '));
  console.log(' win at', tl.win.t, '| modal at', tl.win.modal);
}

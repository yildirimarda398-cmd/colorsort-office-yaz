/* Renk Sıralama / Color Sort Pro — brag video renderer.
 * Every frame is a pure function of time: window.renderAt(t).
 * Visuals mirror components/Tube.tsx (tube geometry, layers, glass strips, cap) and
 * components/GameScreen.tsx (top bar, board cols/tubeW, joker bar, tab bar, win modal).
 */
'use strict';

const Q = new URLSearchParams(location.search);
const VARIANT = Q.get('v') || 'landscape';
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');

let TL = null, BOARDS = null, ICON = null;
let DEBUG_BANDS = false;

// ---- real palette & theme from game/themes.ts ----
const LIQUID = ['#EF4444', '#3B82F6', '#FACC15', '#22C55E', '#A855F7', '#EC4899', '#06B6D4', '#EA580C'];
const THEME = { bg: '#0B1020', panel: '#131A30', border: '#253052', glass: 'rgba(255,255,255,0.08)', edge: 'rgba(255,255,255,0.28)', frame: '#334155' };
const THEME_CARDS = [
  { name: 'Gece', bg: '#0B1020', panel: '#131A30', border: '#253052' },
  { name: 'Mermer', bg: '#161922', panel: '#1F2430', border: '#353C4E' },
  { name: 'Bakır', bg: '#1A120E', panel: '#261A14', border: '#4A3326' },
  { name: 'Obsidyen', bg: '#07090F', panel: '#0F131F', border: '#232B3E' },
];
const GOLD = '#FACC15', TXT = '#F8FAFC', SUB = '#94A3B8', RED = '#EF4444', GREEN = '#22C55E', DARK = '#0B1020';
const FONT = "'Segoe UI'";
const TAU = Math.PI * 2;

// ---- math helpers ----
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, p) => a + (b - a) * p;
const easeOutCubic = (p) => 1 - Math.pow(1 - p, 3);
const easeInCubic = (p) => p * p * p;
const easeInOutCubic = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const easeOutBack = (p) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
const spring = (p) => (p >= 1 ? 1 : 1 - Math.exp(-7 * p) * Math.cos(11 * p));
const bump = (p) => (p < 0.2 ? p / 0.2 : Math.exp(-(p - 0.2) * 6) * Math.cos((p - 0.2) * 14));
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function parseHex(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgba(hex, a) { const [r, g, b] = parseHex(hex); return `rgba(${r},${g},${b},${a})`; }
// same as Tube.tsx shade()
function shade(color, factor) {
  let r, g, b;
  if (color[0] === '#') { [r, g, b] = parseHex(color); }
  else if (color.startsWith('rgb')) { const m = color.match(/[\d.]+/g).map(Number); [r, g, b] = m; }
  else { [r, g, b] = [255, 255, 255]; }
  const f = (v) => Math.min(255, Math.max(0, Math.round(v * factor)));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

// ---- canvas helpers ----
function rr(g, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + rad, y);
  g.arcTo(x + w, y, x + w, y + h, rad);
  g.arcTo(x + w, y + h, x, y + h, rad);
  g.arcTo(x, y + h, x, y, rad);
  g.arcTo(x, y, x + w, y, rad);
  g.closePath();
}
function fillRR(g, x, y, w, h, r, color) { rr(g, x, y, w, h, r); g.fillStyle = color; g.fill(); }
function strokeRR(g, x, y, w, h, r, color, lw = 1) { rr(g, x, y, w, h, r); g.strokeStyle = color; g.lineWidth = lw; g.stroke(); }
function circle(g, x, y, r, color) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = color; g.fill(); }

function txt(g, str, x, y, o = {}) {
  const { size = 32, weight = 700, color = TXT, align = 'left', ls = 0, alpha = 1, baseline = 'alphabetic' } = o;
  if (alpha <= 0.001) return;
  g.save();
  g.globalAlpha *= alpha;
  g.font = `${weight} ${size}px ${FONT}, system-ui, sans-serif`;
  g.textAlign = align; g.textBaseline = baseline;
  g.letterSpacing = ls + 'px';
  g.fillStyle = color;
  g.fillText(str, x, y);
  g.restore();
}
function measure(g, str, size, weight = 700, ls = 0) {
  g.save();
  g.font = `${weight} ${size}px ${FONT}, system-ui, sans-serif`;
  g.letterSpacing = ls + 'px';
  const w = g.measureText(str).width;
  g.restore();
  return w;
}
function fitSize(g, str, maxW, size, weight = 800, ls = 0) {
  const w = measure(g, str, size, weight, ls);
  return w > maxW ? Math.floor(size * maxW / w) : size;
}
// element timing: in/out fade + slide
function el(t, span, inDur = 0.26, outDur = 0.18, dyIn = 26, dyOut = -16) {
  if (!span) return { a: 0, dy: 0, p: 0 };
  const [tIn, tOut] = span;
  if (t < tIn || t > tOut + outDur) return { a: 0, dy: 0, p: 0 };
  const pin = clamp((t - tIn) / inDur);
  const pout = clamp((t - tOut) / outDur);
  const a = Math.min(easeOutCubic(pin), 1 - easeInCubic(pout));
  const dy = (1 - easeOutCubic(pin)) * dyIn + easeInCubic(pout) * dyOut;
  return { a, dy, p: pin };
}
function drawWords(g, words, x, baseline, size, weight, t, span, stagger = 0.06, align = 'left', maxW = 0) {
  if (!span) return;
  const sp = measure(g, ' ', size, weight);
  const ws = words.map((w) => measure(g, w.s, size, weight));
  const total = ws.reduce((a, b) => a + b, 0) + sp * (words.length - 1);
  const sc = maxW && total > maxW ? maxW / total : 1;
  let cx = align === 'center' ? x - (total * sc) / 2 : x;
  g.save();
  g.translate(cx, baseline);
  g.scale(sc, sc);
  let px = 0;
  words.forEach((w, i) => {
    const s = el(t, [span[0] + i * stagger, span[1]], 0.26, 0.18, 26, -16);
    txt(g, w.s, px, s.dy, { size, weight, color: w.c || TXT, alpha: s.a });
    px += ws[i] + sp;
  });
  g.restore();
}

// ---- icons (lucide-style, 24 box) ----
function icon(g, name, cx, cy, size, color, filled = false, lw = 2) {
  g.save();
  g.translate(cx - size / 2, cy - size / 2);
  g.scale(size / 24, size / 24);
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round';
  const P = (d) => new Path2D(d);
  if (name === 'zap') {
    g.beginPath();
    [[13, 2], [3, 14], [10, 14], [8, 22], [21, 10], [14, 10]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath(); g.fill();
  } else if (name === 'undo') {
    g.stroke(P('M9 14 4 9l5-5')); g.stroke(P('M4 9h10.5a5.5 5.5 0 0 1 0 11H11'));
  } else if (name === 'shuffle') {
    g.stroke(P('M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22'));
    g.stroke(P('m18 2 4 4-4 4'));
    g.stroke(P('M2 6h1.9c1.5 0 2.9.9 3.6 2.2'));
    g.stroke(P('M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8'));
    g.stroke(P('m18 14 4 4-4 4'));
  } else if (name === 'plus') {
    g.stroke(P('M5 12h14M12 5v14'));
  } else if (name === 'coins') {
    g.beginPath(); g.arc(8, 8, 6, 0, TAU); g.stroke();
    g.stroke(P('M18.09 10.37A6 6 0 1 1 10.34 18'));
    g.stroke(P('M7 6h1v4'));
    g.stroke(P('m16.71 13.88.7.71-2.82 2.82'));
  } else if (name === 'coin') {
    g.beginPath(); g.arc(12, 12, 9, 0, TAU); g.fill();
    g.beginPath(); g.arc(12, 12, 5.2, 0, TAU); g.strokeStyle = 'rgba(11,16,32,0.45)'; g.lineWidth = 2; g.stroke();
  } else if (name === 'trophy') {
    g.stroke(P('M6 9H4.5a2.5 2.5 0 0 1 0-5H6'));
    g.stroke(P('M18 9h1.5a2.5 2.5 0 0 0 0-5H18'));
    g.stroke(P('M4 22h16'));
    g.stroke(P('M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22'));
    g.stroke(P('M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22'));
    g.stroke(P('M18 2H6v7a6 6 0 0 0 12 0V2Z'));
  } else if (name === 'heart') {
    const p = P('M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z');
    if (filled) g.fill(p, 'nonzero'); else g.stroke(p);
  } else if (name === 'rotate') {
    g.stroke(P('M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8'));
    g.stroke(P('M3 3v5h5'));
  }
  g.restore();
}

function star4(g, x, y, r, color, alpha, rot = 0) {
  if (alpha <= 0.001) return;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y); g.rotate(rot);
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.32;
    const a = (i / 8) * TAU;
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath(); g.fillStyle = color; g.fill();
  g.restore();
}

function drawIconBadge(g, cx, cy, size, radius, scale = 1, alpha = 1) {
  if (alpha <= 0.001) return;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(cx, cy); g.scale(scale, scale);
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 50; g.shadowOffsetY = 22;
  fillRR(g, -size / 2, -size / 2, size, size, radius, '#0B1020');
  g.restore();
  g.save();
  rr(g, -size / 2, -size / 2, size, size, radius); g.clip();
  g.drawImage(ICON, -size / 2, -size / 2, size, size);
  g.restore();
  strokeRR(g, -size / 2, -size / 2, size, size, radius, 'rgba(255,255,255,0.18)', Math.max(1.5, size * 0.012));
  g.restore();
}

// =====================================================================================
//  BACKGROUND
// =====================================================================================
function drawBackground(g, t, opaque = false) {
  const W = TL.width, H = TL.height;
  if (opaque) g.clearRect(0, 0, W, H);
  const base = g.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, '#0B0F19'); base.addColorStop(1, '#0B1020');
  g.fillStyle = base; g.fillRect(0, 0, W, H);
}

function drawAmbient(g, t) {
  const W = TL.width, H = TL.height;
  const vert = TL.layout === 'vertical';
  // soft gold glow behind the phone / center
  const gx = vert ? W / 2 : 1410, gy = vert ? 960 : 520;
  const gr = g.createRadialGradient(gx, gy, 40, gx, gy, vert ? 900 : 760);
  gr.addColorStop(0, 'rgba(250,204,21,0.085)'); gr.addColorStop(1, 'rgba(250,204,21,0)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // cool blue counter-glow on the left
  if (!vert) {
    const b = g.createRadialGradient(420, 900, 20, 420, 900, 720);
    b.addColorStop(0, 'rgba(59,130,246,0.07)'); b.addColorStop(1, 'rgba(59,130,246,0)');
    g.fillStyle = b; g.fillRect(0, 0, W, H);
  }
  // drifting colored orbs (very soft, decorative)
  const spots = vert
    ? [[120, 420], [960, 330], [1010, 1650], [90, 1500], [880, 700], [160, 860]]
    : [[420, 180], [1640, 160], [1580, 960], [180, 760], [880, 1000], [760, 120]];
  for (let i = 0; i < spots.length; i++) {
    const [sx, sy] = spots[i];
    const ox = sx + Math.sin(t * 0.35 + i * 1.7) * 34;
    const oy = sy + Math.cos(t * 0.28 + i * 2.3) * 26;
    const r = 110 + (i % 3) * 42;
    const col = LIQUID[i % 8];
    const og = g.createRadialGradient(ox, oy, 0, ox, oy, r);
    og.addColorStop(0, rgba(col, 0.14)); og.addColorStop(1, rgba(col, 0));
    g.fillStyle = og; g.beginPath(); g.arc(ox, oy, r, 0, TAU); g.fill();
  }
}

// =====================================================================================
//  PHONE / GAME SCREEN
// =====================================================================================
function phoneGeom(v) {
  const { w, h } = v.phone;
  const tabH = 58, jokerH = 62;
  const jokerY = h - tabH - jokerH;
  const boardTop = 106, boardBottom = jokerY;
  return { w, h, tabH, jokerH, jokerY, boardTop, boardBottom, boardCenter: (boardTop + boardBottom) / 2 };
}
function boardGeom(v, n) {
  const G = phoneGeom(v);
  const cols = Math.min(5, Math.max(1, n));
  const tubeW = Math.min(52, (G.w - 44) / cols - 12);
  const tubeH = tubeW * 2.65;
  const rows = Math.ceil(n / cols);
  const rowBlock = tubeH + 6 + 16;
  const totalH = rows * rowBlock - 16;
  const top = G.boardCenter - totalH / 2;
  const pos = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    const rowW = inRow * (tubeW + 8) + (inRow - 1) * 12;
    const startX = (G.w - rowW) / 2;
    pos.push({ x: startX + c * (tubeW + 8 + 12) + (tubeW + 8) / 2, y: top + r * rowBlock, w: tubeW, h: tubeH });
  }
  return { cols, tubeW, tubeH, rows, top, totalH, pos, centerY: top + totalH / 2 };
}

const isComplete = (t) => t.length === 4 && t.every((c) => c === t[0]);

// ---- replay a move list up to time t (mirrors GameScreen.onTubePress + pour) ----
function replay(cfg, board, t, appearFn) {
  let tubes = board.map((b) => [...b]);
  const st = board.map((b, i) => ({ layers: [...b], locked: isComplete(b), completedAt: -1, selP: 0, ...appearFn(i) }));
  const pours = [], ripples = [], completions = [];
  let sel = -1, selT = 0, inFlight = null;
  for (const m of cfg.moves) {
    if (t < m.tTap) break;
    ripples.push({ idx: m.from, t0: m.tTap });
    if (t >= m.tArrive) {
      const src = tubes[m.from], dst = tubes[m.to];
      const color = src[src.length - 1];
      const s = [...src], d = [...dst];
      while (s.length > 0 && s[s.length - 1] === color && d.length < 4) { s.pop(); d.push(color); }
      tubes = tubes.map((x, i) => (i === m.from ? s : i === m.to ? d : x));
      st[m.from].layers = [...s]; st[m.to].layers = [...d];
      if (m.completes) {
        st[m.to].locked = true; st[m.to].completedAt = m.tArrive;
        completions.push({ tube: m.to, t: m.tArrive, color: m.tubeColor });
      }
      if (t < m.tPour + 0.06 && m.completes) { /* just landed */ }
    } else {
      const src = [...tubes[m.from]], dst = [...tubes[m.to]];
      const color = src[src.length - 1];
      let n = 0;
      while (src.length > 0 && src[src.length - 1] === color && dst.length + n < 4) { src.pop(); n++; }
      inFlight = { ...m, p: clamp((t - m.tPour) / (m.tArrive - m.tPour)) };
      if (t >= m.tPour) { st[m.from].layers = src; }
      else { sel = m.from; selT = m.tTap; }
      break;
    }
  }
  if (sel >= 0) st[sel].selP = spring(clamp((t - selT) / 0.16));
  st.forEach((s) => { if (s.completedAt >= 0) s.capT = spring(clamp((t - s.completedAt) / 0.3)); else s.capT = -1; });
  if (inFlight) pours.push(inFlight);
  return { st, pours, ripples, completions };
}

function computeState(t) {
  const v = TL, hd = v.hard;
  const tOut = hd.boardOut[0], tOutEnd = hd.boardOut[1];
  const inNormal = t < tOut;
  const board = inNormal ? BOARDS.normal : BOARDS.hard;
  const n = board.length;
  const bg = boardGeom(v, n);
  const appearFn = (i) => {
    if (inNormal) return { appearP: 1, extraP: -1 };
    const ta = hd.deal[i];
    return { appearP: clamp((t - (ta - 0.2)) / 0.2), extraP: i === n - 1 ? clamp((t - ta) / 0.55) : -1 };
  };
  const cfg = inNormal ? v.normal : hd;
  const rep = replay(cfg, board, t, appearFn);
  const lastComp = rep.completions.length ? rep.completions[rep.completions.length - 1].t : -99;
  const pulse = t - lastComp >= 0 && t - lastComp < 0.48 ? 1 + 0.018 * bump(clamp((t - lastComp) / 0.44)) : 1;

  // old board collapses while the hard board deals in
  let oldBoard = null;
  if (!inNormal && t < tOutEnd) {
    const p = clamp((t - tOut) / (tOutEnd - tOut));
    oldBoard = { geom: boardGeom(v, BOARDS.normal.length), rep: replay(v.normal, BOARDS.normal, t, () => ({ appearP: 1, extraP: -1 })), p };
  }

  // HUD values
  let level = 12;
  if (t >= hd.roll[0]) level = 12 + Math.round(10 * easeInOutCubic(clamp((t - hd.roll[0]) / (hd.roll[1] - hd.roll[0]))));
  const badgeP = clamp((t - hd.badge) / 0.24);
  const pressP = t >= hd.press ? spring(clamp((t - hd.press) / 0.12)) : 0;
  const coins = v.win.coinsFrom + Math.round(v.win.coins * easeOutCubic(clamp((t - (v.win.modal + 0.07)) / v.win.countDur)));
  const modalP = clamp((t - v.win.modal) / 0.2);
  const pointsP = easeOutCubic(clamp((t - v.win.modal) / v.win.countDur));

  // pointer (hard-mode press)
  let pointer = null;
  const pStart = hd.press - 0.55, pEnd = hd.press - 0.04;
  if (t >= pStart && t <= hd.press + 0.42) {
    const G = phoneGeom(v);
    const bw = (G.w - 32 - 12) / 4;
    const bx = 16 + 3 * (bw + 4) + bw / 2, by = G.jokerY + 10 + 21;
    const mp = easeInOutCubic(clamp((t - pStart) / (pEnd - pStart)));
    const x = lerp(bx + 86, bx, mp), y = lerp(by + 150, by, mp);
    const a = clamp((t - pStart) / 0.12) * (1 - clamp((t - (hd.press + 0.1)) / 0.3));
    const pressing = t >= hd.press ? 1 - 0.2 * Math.sin(Math.PI * clamp((t - hd.press) / 0.2)) : 1;
    const ripple = clamp((t - hd.press) / 0.42);
    pointer = { x, y, a, scale: pressing, ripple: t >= hd.press ? ripple : -1 };
  }

  return { inNormal, bg, rep, pulse, oldBoard, level, badgeP, badgeScale: badgeP > 0 ? easeOutBack(badgeP) : 0, pressP, coins, modalP, pointsP, pointer, completions: rep.completions, n, h: phoneGeom(v).h, w: phoneGeom(v).w };
}

// ---- tube (mirrors Tube.tsx) ----
function tubeBodyPath(g, x, y, w, h, rt, rb) {
  g.beginPath();
  g.moveTo(x + rt, y);
  g.lineTo(x + w - rt, y);
  g.arcTo(x + w, y, x + w, y + rt, rt);
  g.lineTo(x + w, y + h - rb);
  g.arcTo(x + w, y + h, x + w - rb, y + h, rb);
  g.lineTo(x + rb, y + h);
  g.arcTo(x, y + h, x, y + h - rb, rb);
  g.lineTo(x, y + rt);
  g.arcTo(x, y, x + rt, y, rt);
  g.closePath();
}

function drawTube(g, s, cx, topY, opt) {
  const { w, h } = opt;
  const appearP = s.appearP;
  if (appearP <= 0) return;
  const aIn = clamp(appearP * 2.2);
  const yOff = -(1 - easeOutBack(appearP)) * 78;
  const selP = s.selP || 0;
  const selected = selP > 0.02;
  const locked = s.locked;
  g.save();
  g.globalAlpha *= aIn * (opt.alphaMul ?? 1);
  g.translate(cx, topY + yOff);
  if (selP > 0) {
    g.translate(0, -16 * selP);
    g.translate(0, h / 2); g.scale(1 + 0.05 * selP, 1 + 0.05 * selP); g.translate(0, -h / 2);
  }
  const edgeCol = selected || locked ? GOLD : THEME.edge;
  const edgeW = selected || locked ? 2.5 : 1.5;
  const bodyTop = 6;

  // body fill (glass)
  tubeBodyPath(g, -w / 2, bodyTop, w, h, 4, w / 2);
  g.fillStyle = THEME.glass; g.fill();
  // liquid layers, clipped to body
  g.save();
  tubeBodyPath(g, -w / 2, bodyTop, w, h, 4, w / 2);
  g.clip();
  const unitH = (h - 10 - 4) / 4;
  const layers = s.layers;
  for (let i = 0; i < layers.length; i++) {
    const hex = LIQUID[layers[i] % LIQUID.length];
    const isTop = i === layers.length - 1;
    const isBottom = i === 0;
    const yBottom = bodyTop + h - 3 - i * unitH;
    const yTop = yBottom - unitH;
    const lx = -w / 2 + 2, lw = w - 4;
    // layer fill (rounded bottom on the bottom layer)
    if (isBottom) { tubeBodyPath(g, lx, yTop, lw, unitH, 0, w / 2 - 4); g.fillStyle = hex; g.fill(); }
    else { g.fillStyle = hex; g.fillRect(lx, yTop, lw, unitH); }
    // inner gloss strip
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.fillRect(lx + 4, yTop, Math.max(4, w * 0.14), unitH);
    // top edge
    g.fillStyle = shade(hex, isTop ? 1.28 : 0.92);
    g.fillRect(lx, yTop, lw, isTop ? 3 : 0.5);
    // bottom edge on the lowest layer
    if (isBottom) { g.fillStyle = shade(hex, 0.78); g.fillRect(lx, yBottom - 3, lw, 3); }
    // meniscus
    if (isTop) { g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(lx, yTop, lw, 4); }
  }
  // glass highlight strips
  fillRR(g, -w / 2 + 6, bodyTop + 10, 4, h - 28, 2, 'rgba(255,255,255,0.28)');
  fillRR(g, w / 2 - 8, bodyTop + 16, 2, h - 40, 1, 'rgba(255,255,255,0.14)');
  g.restore();

  // body border
  tubeBodyPath(g, -w / 2, bodyTop, w, h, 4, w / 2);
  g.strokeStyle = edgeCol; g.lineWidth = edgeW; g.stroke();
  // rim (lip)
  fillRR(g, -w / 2 - 4, 0, w + 8, 8, 6, THEME.glass);
  strokeRR(g, -w / 2 - 4, 0, w + 8, 8, 6, edgeCol, edgeW);

  // cork cap when locked
  if (locked && s.capT >= 0) {
    const cp = s.capT;
    const aCap = clamp(cp * 3);
    const cw = w * 0.78;
    const cy = -10 + (1 - easeOutBack(clamp(cp))) * 0 - (1 - clamp(cp)) * 40;
    g.save();
    g.globalAlpha *= aCap;
    g.translate(0, cy + 8);
    g.rotate((1 - clamp(cp)) * -1.22);
    g.translate(0, -(cy + 8));
    fillRR(g, -cw / 2, cy, cw, 16, 5, THEME.frame);
    strokeRR(g, -cw / 2, cy, cw, 16, 5, 'rgba(255,255,255,0.2)', 1);
    fillRR(g, -cw * 0.65 / 2, cy + 6.5, cw * 0.65, 3, 2, GOLD);
    g.restore();
  }

  // extra-tube gold ring (hard mode's +1 tube landing)
  if (s.extraP >= 0 && s.extraP < 1) {
    const p = s.extraP;
    const e = easeOutCubic(p);
    const pad = 4 + e * 26;
    g.save();
    g.globalAlpha *= (1 - p) * 0.9;
    strokeRR(g, -w / 2 - pad, bodyTop - pad, w + pad * 2, h + pad * 2, w / 2 + pad, GOLD, 3);
    g.restore();
  }
  if (s.extraP >= 0 && s.extraP < 1) {
    // soft golden glow while settling
    const p = s.extraP;
    g.save();
    g.globalAlpha *= Math.sin(Math.PI * Math.min(1, p)) * 0.5;
    g.shadowColor = GOLD; g.shadowBlur = 26;
    tubeBodyPath(g, -w / 2, bodyTop, w, h, 4, w / 2);
    g.strokeStyle = GOLD; g.lineWidth = 2; g.stroke();
    g.restore();
  }
  g.restore();
}

function drawBoard(g, st, t) {
  const { bg, rep, pulse } = st;
  g.save();
  g.translate(bg.w / 2, bg.centerY); g.scale(pulse, pulse); g.translate(-bg.w / 2, -bg.centerY);
  // tubes
  rep.st.forEach((s, i) => {
    const p = bg.pos[i];
    drawTube(g, s, p.x, p.y, { w: p.w, h: p.h });
  });
  // in-flight pour droplets
  for (const m of rep.pours) {
    const a = bg.pos[m.from], b = bg.pos[m.to];
    const P0 = { x: a.x, y: a.y - 24 }, P1 = { x: b.x, y: b.y + 4 };
    const C = { x: (P0.x + P1.x) / 2, y: Math.min(P0.y, P1.y) - 118 };
    const hex = LIQUID[m.colorIdx % LIQUID.length];
    const r = a.w * 0.3;
    const bez = (u) => ({ x: (1 - u) * (1 - u) * P0.x + 2 * (1 - u) * u * C.x + u * u * P1.x, y: (1 - u) * (1 - u) * P0.y + 2 * (1 - u) * u * C.y + u * u * P1.y });
    for (let j = 0; j < m.units; j++) {
      const u = clamp((m.p * (1 + 0.3 * (m.units - 1)) - 0.3 * j) / (1 + 0.0), 0, 1);
      const pt = bez(u);
      // trailing
      for (let k = 1; k <= 2; k++) {
        const ut = clamp(u - k * 0.07);
        const qt = bez(ut);
        circle(g, qt.x, qt.y, r * (0.62 - 0.16 * k), rgba(hex, 0.55 - 0.18 * k));
      }
      circle(g, pt.x, pt.y, r, hex);
      circle(g, pt.x - r * 0.3, pt.y - r * 0.35, r * 0.28, 'rgba(255,255,255,0.35)');
    }
    // splash glow at the destination as it lands
    if (m.p > 0.72) {
      const sp = (m.p - 0.72) / 0.28;
      g.save();
      g.globalAlpha *= (1 - sp) * 0.8;
      const gg = g.createRadialGradient(b.x, b.y + 10, 2, b.x, b.y + 10, 40 + sp * 30);
      gg.addColorStop(0, rgba(hex, 0.75)); gg.addColorStop(1, rgba(hex, 0));
      g.fillStyle = gg; g.beginPath(); g.arc(b.x, b.y + 10, 40 + sp * 30, 0, TAU); g.fill();
      g.restore();
    }
  }
  // tap ripples on the source tubes
  for (const rp of rep.ripples) {
    const dt = t - rp.t0;
    if (dt < 0 || dt > 0.34) continue;
    const p = rp.idx < bg.pos.length ? bg.pos[rp.idx] : null;
    if (!p) continue;
    const e = dt / 0.34;
    g.save();
    g.globalAlpha *= (1 - e) * 0.42;
    g.strokeStyle = GOLD; g.lineWidth = 2.5 * (1 - e) + 1;
    g.beginPath(); g.arc(p.x, p.y + p.h * 0.5, 30 + e * 36, 0, TAU); g.stroke();
    g.restore();
  }
  // sparkles on completions
  for (const c of rep.completions) {
    const dt = t - c.t;
    if (dt < 0 || dt > 0.6) continue;
    const p = bg.pos[c.tube];
    const hex = LIQUID[c.color % LIQUID.length];
    const ox = p.x, oy = p.y + 2;
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * TAU + hash(c.tube * 31 + i) * 0.6;
      const speed = 70 + hash(i * 7 + c.tube) * 150;
      const dist = speed * dt * (1 - dt * 0.9);
      const px = ox + Math.cos(ang) * dist;
      const py = oy + Math.sin(ang) * dist * 0.85 + 90 * dt * dt;
      const a = 1 - Math.pow(dt / 0.6, 1.4);
      const size = 4 + hash(i * 3 + c.tube) * 4.5;
      if (i % 3 === 0) star4(g, px, py, size * 1.5, i % 2 ? GOLD : '#FFF7CC', a, dt * 3 + i);
      else if (i % 3 === 1) star4(g, px, py, size * 1.25, hex, a, -dt * 2 + i);
      else circle(g, px, py, size * 0.55, rgba(GOLD, a));
    }
  }
  g.restore();

  // collapsing old board while switching to hard mode
  if (st.oldBoard) {
    const ob = st.oldBoard;
    g.save();
    g.globalAlpha *= 1 - ob.p;
    g.translate(0, ob.p * 26);
    g.translate(ob.geom.w / 2, ob.geom.centerY); g.scale(1 - 0.08 * ob.p, 1 - 0.08 * ob.p); g.translate(-ob.geom.w / 2, -ob.geom.centerY);
    ob.rep.st.forEach((s, i) => {
      const p = ob.geom.pos[i];
      drawTube(g, { ...s, selP: 0 }, p.x, p.y, { w: p.w, h: p.h, alphaMul: 1 });
    });
    g.restore();
  }
}

// ---- HUD pieces ----
function drawTopBar(g, st, t, G) {
  const w = G.w, y0 = 56;
  const lvlTxt = `Bölüm ${st.level}`;
  // level text; keep the LEFT edge fixed while the number rolls
  txt(g, lvlTxt, 14, y0 + 28, { size: 16, weight: 800, color: TXT });
  const lw = measure(g, lvlTxt, 16, 800);
  if (st.badgeP > 0) {
    const label = 'HARD';
    const bw = measure(g, label, 9, 800) + 10;
    g.save();
    g.globalAlpha *= clamp(st.badgeP * 3);
    g.translate(14 + lw + 8 + bw / 2, y0 + 20);
    g.rotate(-0.16 * (1 - clamp(st.badgeP)));
    g.scale(st.badgeScale, st.badgeScale);
    fillRR(g, -bw / 2, -9, bw, 18, 6, RED);
    txt(g, label, 0, 3.2, { size: 9, weight: 800, color: '#FFFFFF', align: 'center' });
    g.restore();
  }
  // lives pill (4 of 5)
  const lpx = w / 2 - 50, lpy = y0 + 2, lpw = 100, lph = 28;
  fillRR(g, lpx, lpy, lpw, lph, 14, THEME.panel); strokeRR(g, lpx, lpy, lpw, lph, 14, THEME.border, 1);
  for (let i = 0; i < 5; i++) {
    const hx = lpx + 16 + i * 17, hy = lpy + 14;
    icon(g, 'heart', hx, hy, 13, i < 4 ? GOLD : THEME.border, i < 4, 2.2);
  }
  // right cluster: coins • reset • TR|EN
  const langW = measure(g, 'TR', 12, 600) + 3 + measure(g, '|', 11, 600) + 3 + measure(g, 'EN', 12, 600);
  const langRight = w - 14;
  txt(g, 'EN', langRight, y0 + 25, { size: 12, weight: 600, color: SUB, align: 'right' });
  txt(g, '|', langRight - measure(g, 'EN', 12, 600) - 3, y0 + 25, { size: 11, weight: 600, color: '#475569', align: 'right' });
  txt(g, 'TR', langRight - measure(g, 'EN', 12, 600) - 6 - measure(g, '|', 11, 600), y0 + 25, { size: 12, weight: 600, color: GOLD, align: 'right' });
  const resetR = langRight - langW - 10, resetS = 28;
  fillRR(g, resetR - resetS, y0 + 2, resetS, resetS, 12, THEME.panel); strokeRR(g, resetR - resetS, y0 + 2, resetS, resetS, 12, THEME.border, 1);
  icon(g, 'rotate', resetR - resetS / 2, y0 + 16, 14, TXT, false, 2.2);
  const coinStr = String(st.coins);
  const cw = 9 + 14 + 4 + measure(g, coinStr, 13, 700) + 9;
  const cx0 = resetR - resetS - 6 - cw;
  fillRR(g, cx0, y0 + 3, cw, 26, 13, THEME.panel); strokeRR(g, cx0, y0 + 3, cw, 26, 13, THEME.border, 1);
  icon(g, 'coin', cx0 + 9 + 7, y0 + 16, 14, GOLD);
  txt(g, coinStr, cx0 + 9 + 14 + 4, y0 + 20.5, { size: 13, weight: 700, color: TXT });
}

function drawJokerBar(g, st, t, G) {
  const w = G.w, y = G.jokerY + 10, h = 42, gap = 4, pad = 16;
  const bw = (w - pad * 2 - gap * 3) / 4;
  const items = [
    { label: 'Geri Al', cost: 10, ic: 'undo' },
    { label: 'Karıştır', cost: 12, ic: 'shuffle' },
    { label: '+1 Tüp', cost: 20, ic: 'plus' },
    { label: 'Zor Mod', ic: 'zap', gold: true },
  ];
  items.forEach((it, i) => {
    const x = pad + i * (bw + gap);
    const pressed = it.gold && st.pressP > 0;
    g.save();
    if (pressed) {
      g.translate(x + bw / 2, y + h / 2); g.scale(1 - 0.04 * st.pressP, 1 - 0.04 * st.pressP); g.translate(-(x + bw / 2), -(y + h / 2));
    }
    if (it.gold) g.globalAlpha *= st.pressP > 0 ? 0.62 : 1;
    fillRR(g, x, y, bw, h, 14, THEME.panel);
    strokeRR(g, x, y, bw, h, 14, it.gold && st.pressP > 0 ? rgba(GOLD, 0.6) : THEME.border, 1);
    // content row
    g.font = `600 11px ${FONT}, system-ui, sans-serif`; g.letterSpacing = '0px';
    const lw = g.measureText(it.label).width;
    const cw = it.cost ? 18 : 0;
    const rowW = 12 + 2 + lw + (cw ? 2 + cw : 0);
    let x0 = x + (bw - rowW) / 2;
    icon(g, it.ic, x0 + 6, y + h / 2, 12, it.gold ? GOLD : TXT, false, 2.4);
    x0 += 14;
    txt(g, it.label, x0, y + h / 2 + 4, { size: 11, weight: 600, color: it.gold ? TXT : TXT });
    if (it.cost) {
      const bx = x0 + lw + 2;
      fillRR(g, bx, y + h / 2 - 6.5, 18, 13, 5, GOLD);
      txt(g, String(it.cost), bx + 9, y + h / 2 + 2.8, { size: 8, weight: 800, color: DARK, align: 'center' });
    }
    g.restore();
  });
  // press flash ring
  if (st.pressP > 0 && t < TL.hard.press + 0.5) {
    const p = clamp((t - TL.hard.press) / 0.5);
    const x = pad + 3 * (bw + gap);
    g.save();
    g.globalAlpha *= (1 - p) * 0.9;
    strokeRR(g, x - p * 14, y - p * 14, bw + p * 28, h + p * 28, 14 + p * 12, RED, 3);
    g.restore();
  }
}

function drawTabBar(g, t, G) {
  const w = G.w, y = G.h - 58;
  fillRR(g, 0, y, w, 58, 0, THEME.panel);
  g.fillStyle = THEME.border; g.fillRect(0, y, w, 1);
  const tabs = [['zap', 'Ödüller'], ['undo', 'Görevler'], ['trophy', 'Lig'], ['coins', 'Mağaza']];
  tabs.forEach(([ic, label], i) => {
    const cx = (w / 4) * (i + 0.5);
    icon(g, ic, cx, y + 22, 20, SUB, false, 1.9);
    txt(g, label, cx, y + 46, { size: 10, weight: 600, color: SUB, align: 'center' });
  });
}

// confetti (ConfettiCannon count=90 from the top center, colors = LIQUID_COLORS)
function drawConfetti(g, t, w, h) {
  const dt = t - TL.win.t;
  if (dt < 0 || dt > 2.5) return;
  const n = 90;
  for (let i = 0; i < n; i++) {
    const r1 = hash(i * 4.1 + 1), r2 = hash(i * 7.3 + 2), r3 = hash(i * 3.7 + 3), r4 = hash(i * 9.1 + 4), r5 = hash(i * 5.9 + 5);
    const ang = (r1 - 0.5) * 1.5; // spread
    const sp = 320 + r2 * 380;
    const vx = Math.sin(ang) * sp;
    const vy = Math.cos(ang) * sp * 0.85;
    const x = w / 2 + vx * dt + Math.sin(dt * 4 + i) * 14;
    const y = -24 + vy * dt + 0.5 * 520 * dt * dt;
    if (y > h + 30) continue;
    const a = dt < 1.7 ? 1 : clamp(1 - (dt - 1.7) / 0.7);
    if (a <= 0.001) continue;
    const pw = 6 + r3 * 5, ph = 10 + r4 * 7;
    g.save();
    g.globalAlpha *= a;
    g.translate(x, y);
    g.rotate(r5 * TAU + dt * (r4 - 0.5) * 16);
    g.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(dt * (5 + r3 * 5) + r5 * 6)));
    g.fillStyle = LIQUID[i % 8];
    g.fillRect(-pw / 2, -ph / 2, pw, ph);
    g.restore();
  }
}

function drawModal(g, st, t, G) {
  if (t < TL.win.modal) return;
  const w = G.w, h = G.h;
  const a = easeOutCubic(st.modalP);
  const wm = TL.win;
  const cardW = 320, pad = 22;
  const cardH = 322;
  const cardX = (w - cardW) / 2, cardY = (h - cardH) / 2 + 6;
  g.save();
  g.globalAlpha *= a;
  g.translate(w / 2, cardY + cardH / 2);
  const cs = 0.94 + 0.06 * easeOutBack(st.modalP);
  g.scale(cs, cs);
  g.translate(-w / 2, -(cardY + cardH / 2));
  fillRR(g, cardX, cardY, cardW, cardH, 18, THEME.panel);
  strokeRR(g, cardX, cardY, cardW, cardH, 18, THEME.border, 1);
  // title
  txt(g, 'Bölüm Tamam!', w / 2, cardY + pad + 24, { size: 24, weight: 800, color: TXT, align: 'center' });
  // coins row
  const coinY = cardY + pad + 24 + 16 + 20;
  icon(g, 'coin', w / 2 - 20, coinY, 20, GOLD);
  txt(g, String(wm.coins), w / 2 - 4, coinY + 8, { size: 24, weight: 800, color: GOLD });
  // bonus tag
  txt(g, `+ Geri almadan 3`, w / 2, coinY + 32, { size: 12, weight: 700, color: GREEN, align: 'center' });
  // point box
  const pbY = coinY + 44;
  txt(g, `puan: +${wm.pointBase}`, w / 2, pbY + 13, { size: 12, weight: 700, color: SUB, align: 'center' });
  txt(g, `Geri almadan: +${wm.pointBonus}`, w / 2, pbY + 31, { size: 12, weight: 700, color: GREEN, align: 'center' });
  const shown = Math.round(wm.pointTotal * st.pointsP);
  const pop = 1 + 0.12 * Math.sin(Math.PI * clamp((t - wm.modal) / 0.85) ) * 0;
  txt(g, `+${shown} puan`, w / 2, pbY + 58, { size: 20, weight: 800, color: GOLD, align: 'center' });
  // gold button
  const btnY = cardY + cardH - pad - 44;
  fillRR(g, cardX + pad, btnY, cardW - pad * 2, 44, 12, GOLD);
  txt(g, 'Sonraki Bölüm', w / 2, btnY + 28, { size: 14, weight: 800, color: DARK, align: 'center' });
  g.restore();
}

function drawPointer(g, p) {
  if (!p || p.a <= 0.001) return;
  g.save();
  g.globalAlpha *= p.a;
  if (p.ripple >= 0) {
    g.save();
    g.globalAlpha *= (1 - p.ripple) * 0.85;
    g.strokeStyle = '#FFFFFF'; g.lineWidth = 3;
    g.beginPath(); g.arc(p.x, p.y, 20 + p.ripple * 36, 0, TAU); g.stroke();
    g.restore();
  }
  g.translate(p.x, p.y); g.scale(p.scale, p.scale);
  g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 10; g.shadowOffsetY = 3;
  circle(g, 0, 0, 20, 'rgba(255,255,255,0.22)');
  g.shadowColor = 'transparent';
  g.beginPath(); g.arc(0, 0, 20, 0, TAU); g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 2.5; g.stroke();
  circle(g, 0, 0, 8, GOLD);
  g.restore();
}

function drawScreen(g, t, st, G) {
  const w = G.w, h = G.h;
  // screen background with soft gold glow
  g.fillStyle = THEME.bg; g.fillRect(0, 0, w, h);
  const gr = g.createRadialGradient(w / 2, h * 0.26, 10, w / 2, h * 0.26, 430);
  gr.addColorStop(0, 'rgba(250,204,21,0.085)'); gr.addColorStop(1, 'rgba(250,204,21,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);

  // dynamic island
  fillRR(g, w / 2 - 58, 14, 116, 30, 15, '#000000');
  circle(g, w / 2 + 34, 29, 5, '#1e293b');

  drawTopBar(g, st, t, G);
  drawBoard(g, st, t);
  drawJokerBar(g, st, t, G);
  drawTabBar(g, t, G);
  drawPointer(g, st.pointer);
  // backdrop dim → confetti → modal card: the card stays clean and readable on top of the confetti
  if (t >= TL.win.modal) {
    g.save();
    g.globalAlpha *= easeOutCubic(st.modalP);
    g.fillStyle = 'rgba(0,0,0,0.72)'; g.fillRect(0, 0, w, h);
    g.restore();
  }
  drawConfetti(g, t, w, h);
  drawModal(g, st, t, G);
}

function drawPhone(g, t, st) {
  const v = TL, ph = v.phone, G = phoneGeom(v);
  const w = G.w, h = G.h;
  const zoomIn = easeInOutCubic(clamp((t - ph.zoom[0]) / (ph.zoom[1] - ph.zoom[0])));
  const zoomOut = easeInOutCubic(clamp((t - ph.zoomOut[0]) / (ph.zoomOut[1] - ph.zoomOut[0])));
  const zoom = ph.zoom[2] + (ph.zoom[3] - ph.zoom[2]) * (zoomIn - zoomOut);
  const cx = ph.cx, cy = ph.top + (h * ph.scale) / 2;
  const slideP = easeOutCubic(clamp((t - ph.inAt) / ph.inDur));
  const slideX = (1 - slideP) * 170;
  g.save();
  g.globalAlpha = clamp((t - ph.inAt) / (ph.inDur * 0.55)) * (1 - clamp((t - (v.scenes.outro[0] - 0.2)) / 0.2));
  if (g.globalAlpha <= 0.002) { g.restore(); return; }
  g.translate(cx + slideX, cy);
  g.scale(ph.scale * zoom, ph.scale * zoom);
  g.translate(-cx, -cy);
  g.translate(cx - w / 2, ph.top);

  // shadow + body
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 80; g.shadowOffsetY = 36;
  fillRR(g, 0, 0, w, h, 56, '#0B1020');
  g.restore();
  g.save();
  rr(g, 0, 0, w, h, 56); g.clip();
  drawScreen(g, t, st, G);
  g.restore();
  strokeRR(g, 0, 0, w, h, 56, 'rgba(255,255,255,0.16)', 2.5);
  // side buttons (subtle hardware detail)
  fillRR(g, -3, 170, 4, 56, 2, 'rgba(255,255,255,0.22)');
  fillRR(g, -3, 246, 4, 96, 2, 'rgba(255,255,255,0.22)');
  fillRR(g, w - 1, 230, 4, 120, 2, 'rgba(255,255,255,0.22)');
  g.restore();
}

// =====================================================================================
//  SCENES: TEXT / SPLASH / OUTRO
// =====================================================================================
function drawSplash(g, t) {
  const v = TL, s = v.text.splash, W = v.width, vert = v.layout === 'vertical';
  const outP = easeInCubic(clamp((t - s.out[0]) / (s.out[1] - s.out[0])));
  const cx = W / 2, iconCY = vert ? 760 : 398, focusY = vert ? 820 : 520;
  g.save();
  g.globalAlpha = 1 - outP;
  const z = 1 + outP * 0.6;
  g.translate(cx, focusY); g.scale(z, z); g.translate(-cx, -focusY);

  // glow
  const gr = g.createRadialGradient(cx, iconCY, 10, cx, iconCY, 460);
  gr.addColorStop(0, 'rgba(250,204,21,0.22)'); gr.addColorStop(0.5, 'rgba(250,204,21,0.06)'); gr.addColorStop(1, 'rgba(250,204,21,0)');
  g.fillStyle = gr; g.fillRect(cx - 620, iconCY - 520, 1240, 1040);

  // colored orbs orbiting gently
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + t * 0.42 + i * 0.3;
    const rad = 250 + 70 * Math.sin(i * 2.1 + t * 0.8);
    const ox = cx + Math.cos(a) * rad * 1.55;
    const oy = iconCY + Math.sin(a) * rad * 0.72;
    const col = LIQUID[i % 8];
    const r = 9 + (i % 3) * 6;
    g.save();
    g.globalAlpha *= 0.5 + 0.3 * Math.sin(t * 3 + i);
    const og = g.createRadialGradient(ox, oy, 0, ox, oy, r * 3.2);
    og.addColorStop(0, rgba(col, 0.9)); og.addColorStop(0.35, rgba(col, 0.35)); og.addColorStop(1, rgba(col, 0));
    g.fillStyle = og; g.beginPath(); g.arc(ox, oy, r * 3.2, 0, TAU); g.fill();
    g.restore();
  }

  // real app icon (spring 0.94 → 1, like IntroSplash)
  const ip = spring(clamp((t - s.iconIn) / 0.45));
  const isz = (vert ? 232 : 212) * (0.94 + 0.06 * ip);
  drawIconBadge(g, cx, iconCY, isz, isz * 0.225, 1, clamp((t - s.iconIn) / 0.12));

  // title + subtitle (exact IntroSplash copy)
  const tp = easeOutCubic(clamp((t - s.titleIn) / 0.3));
  txt(g, 'Renk Sıralama', cx, (vert ? 982 : 622) + (1 - tp) * 20, { size: vert ? 100 : 94, weight: 800, color: GOLD, align: 'center', alpha: tp });
  const sp = easeOutCubic(clamp((t - s.subIn) / 0.3));
  txt(g, 'Color Sort Pro', cx, (vert ? 1044 : 682) + (1 - sp) * 16, { size: vert ? 34 : 32, weight: 600, color: SUB, align: 'center', alpha: sp, ls: 1.5 });
  g.restore();
}

function drawOutro(g, t) {
  const v = TL, o = v.text.outro, W = v.width, H = v.height, vert = v.layout === 'vertical';
  const cx = W / 2;
  const inP = clamp((t - (v.scenes.outro[0] - 0.04)) / 0.22);
  const fade = 1 - clamp((t - o.fadeOut[0]) / (o.fadeOut[1] - o.fadeOut[0]));
  g.save();
  g.globalAlpha = inP * fade;
  drawBackground(g, t, false);
  // glow + orbs
  const gy = vert ? 800 : 300;
  const gr = g.createRadialGradient(cx, gy, 20, cx, gy, vert ? 760 : 620);
  gr.addColorStop(0, 'rgba(250,204,21,0.17)'); gr.addColorStop(0.55, 'rgba(250,204,21,0.045)'); gr.addColorStop(1, 'rgba(250,204,21,0)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + t * 0.3 + i;
    const rad = 300 + 60 * Math.sin(i * 1.9 + t * 0.6);
    const ox = cx + Math.cos(a) * rad * (vert ? 1.25 : 2.0);
    const oy = gy + Math.sin(a) * rad * 0.62 + (vert ? 30 : 10);
    const col = LIQUID[(i + 3) % 8];
    const r = 70 + (i % 3) * 30;
    const og = g.createRadialGradient(ox, oy, 0, ox, oy, r);
    og.addColorStop(0, rgba(col, 0.2)); og.addColorStop(1, rgba(col, 0));
    g.fillStyle = og; g.beginPath(); g.arc(ox, oy, r, 0, TAU); g.fill();
  }
  g.restore();

  g.save();
  g.globalAlpha = fade;
  // icon
  const ip = clamp((t - o.iconIn) / 0.45);
  const isz = vert ? 236 : 216;
  drawIconBadge(g, cx, vert ? 735 : 236, isz, isz * 0.225, 0.86 + 0.14 * spring(ip), clamp(ip * 2.2));
  // title
  const tp = el(t, [o.titleIn, 99], 0.28, 0.2);
  txt(g, 'Renk Sıralama', cx, (vert ? 992 : 478) + tp.dy, { size: vert ? 102 : 106, weight: 800, color: GOLD, align: 'center', alpha: tp.a });
  const sp = el(t, [o.subIn, 99], 0.28, 0.2);
  txt(g, 'Color Sort Pro', cx, (vert ? 1050 : 540) + sp.dy, { size: vert ? 34 : 34, weight: 600, color: SUB, align: 'center', alpha: sp.a, ls: 1.5 });
  const tg = el(t, [o.taglineIn, 99], 0.28, 0.2);
  txt(g, 'Her bölüm yeni bir renk bulmacası.', cx, (vert ? 1140 : 640) + tg.dy, { size: fitSize(g, 'Her bölüm yeni bir renk bulmacası.', vert ? 940 : 1200, vert ? 38 : 42, 600), weight: 600, color: TXT, align: 'center', alpha: tg.a });
  // theme cards
  const th = el(t, [o.themesIn, 99], 0.28, 0.2);
  if (th.a > 0.001) {
    const cw = vert ? 188 : 200, ch = 78, gap = vert ? 14 : 18;
    const total = 4 * cw + 3 * gap;
    const x0 = cx - total / 2, y0 = (vert ? 1186 : 694) + th.dy;
    THEME_CARDS.forEach((c, i) => {
      const x = x0 + i * (cw + gap);
      g.save();
      g.globalAlpha *= th.a;
      fillRR(g, x, y0, cw, ch, 18, c.panel);
      strokeRR(g, x, y0, cw, ch, 18, i === 3 ? rgba(GOLD, 0.55) : c.border, 1.5);
      fillRR(g, x + 16, y0 + 24, 30, 30, 9, c.bg);
      strokeRR(g, x + 16, y0 + 24, 30, 30, 9, c.border, 1.5);
      txt(g, c.name, x + 58, y0 + 47, { size: 25, weight: 700, color: TXT });
      g.restore();
    });
  }
  g.restore();
}

// ---- text blocks for the game scenes ----
function kicker(g, t, span, x, y, label, color, align = 'left', ls = 6, iconName = null, iconColor = null) {
  const s = el(t, span, 0.24, 0.16, 16, -12);
  if (s.a <= 0.001) return;
  const size = 24, weight = 700;
  const tw = measure(g, label, size, weight, ls);
  const iw = iconName ? 32 : 0;
  const total = tw + iw;
  let sx = align === 'center' ? x - total / 2 : x;
  if (iconName) { icon(g, iconName, sx + 11, y + s.dy - 9, 24, iconColor || color); sx += iw; }
  txt(g, label, sx, y + s.dy, { size, weight, color, align: 'left', ls, alpha: s.a });
  return s;
}

function chipCard(g, t, span, x, y, w, h, tCount, count, total, alignCenterX = null) {
  const s = el(t, span, 0.26, 0.18, 22, -14);
  if (s.a <= 0.001) return;
  const cx = alignCenterX != null ? alignCenterX - w / 2 : x;
  g.save();
  g.globalAlpha *= s.a;
  g.translate(0, s.dy);
  fillRR(g, cx, y, w, h, 22, THEME.panel);
  strokeRR(g, cx, y, w, h, 22, THEME.border, 1.5);
  txt(g, 'Tamamlanan', cx + 26, y + h / 2 + 9, { size: 25, weight: 600, color: SUB });
  // pips
  const px0 = cx + 26 + measure(g, 'Tamamlanan', 25, 600) + 22;
  for (let i = 0; i < total; i++) {
    const px = px0 + i * 36 + 11, py = y + h / 2;
    const on = i < count;
    if (on) circle(g, px, py, 11, GOLD); else { circle(g, px, py, 11, 'rgba(255,255,255,0.08)'); }
    if (!on) { g.beginPath(); g.arc(px, py, 11, 0, TAU); g.strokeStyle = THEME.border; g.lineWidth = 1.5; g.stroke(); }
  }
  // counter with pop
  const dt = t - tCount;
  const pop = dt >= 0 && dt < 0.28 ? 1 + 0.28 * Math.sin(Math.PI * dt / 0.28) : 1;
  g.save();
  g.translate(cx + w - 30, y + h / 2 + 18);
  g.scale(pop, pop);
  txt(g, `${count}/${total}`, 0, 0, { size: 46, weight: 800, color: GOLD, align: 'right' });
  g.restore();
  g.restore();
}

function drawGameText(g, t) {
  const v = TL, T = v.text, vert = v.layout === 'vertical';
  const X = vert ? 540 : 112;
  const SC = v.scenes;

  // ---------------- REVEAL ----------------
  if (t < SC.hard[0] + 0.35) {
    if (vert) {
      kicker(g, t, T.reveal.kicker, X, 298, 'COLOR SORT PRO', GOLD, 'center');
      drawWords(g, [{ s: 'Renk', c: TXT }, { s: 'Sıralama', c: GOLD }], X, 424, 106, 800, t, T.reveal.h1, 0.08, 'center', 980);
      const s = el(t, T.reveal.sub1, 0.26, 0.18, 20, -14);
      txt(g, 'Renkleri tüplere ayır, bölümü tamamla.', X, 484 + s.dy, { size: fitSize(g, 'Renkleri tüplere ayır, bölümü tamamla.', 980, 40, 600), weight: 600, color: SUB, align: 'center', alpha: s.a });
      const comps = v.normal.moves.filter((m) => m.completes && t >= m.tArrive);
      const cc = comps.length ? comps[comps.length - 1] : null;
      chipCard(g, t, T.reveal.chip, 0, 1436, 540, 88, cc ? cc.tArrive : -9, comps.length, 5, 540);
    } else {
      kicker(g, t, T.reveal.kicker, X, 300, 'COLOR SORT PRO', GOLD);
      drawWords(g, [{ s: 'Renk', c: TXT }, { s: 'Sıralama', c: GOLD }], X, 452, 126, 800, t, T.reveal.h1, 0.08, 'left', 800);
      const s1 = el(t, T.reveal.sub1, 0.26, 0.18, 22, -14);
      txt(g, 'Renkleri tüplere ayır,', X, 544 + s1.dy, { size: 48, weight: 600, color: SUB, alpha: s1.a });
      const s2 = el(t, T.reveal.sub2, 0.26, 0.18, 22, -14);
      txt(g, 'bölümü tamamla.', X, 606 + s2.dy, { size: 48, weight: 600, color: SUB, alpha: s2.a });
      const comps = v.normal.moves.filter((m) => m.completes && t >= m.tArrive);
      const cc = comps.length ? comps[comps.length - 1] : null;
      chipCard(g, t, T.reveal.chip, X, 690, 560, 110, cc ? cc.tArrive : -9, comps.length, 5);
    }
  }

  // ---------------- HARD MODE ----------------
  if (t >= SC.hard[0] - 0.05 && t < SC.solve[0] + 0.35) {
    const H = T.hard;
    if (vert) {
      kicker(g, t, H.kicker, X, 292, 'ZOR MOD', RED, 'center', 6, 'zap', RED);
      const s = el(t, H.h1, 0.26, 0.18, 0, 0);
      if (s.a > 0.001) {
        g.save();
        g.globalAlpha *= s.a;
        const sc = 0.9 + 0.1 * spring(s.p);
        g.translate(X, 412); g.scale(sc, sc);
        txt(g, 'Zor Mod.', 0, 0, { size: 124, weight: 800, color: TXT, align: 'center' });
        g.restore();
      }
      // Bölüm 12 → Bölüm 22
      const l2 = el(t, H.line2, 0.26, 0.18, 20, -14);
      if (l2.a > 0.001) {
        const size = 48, wt = 800;
        const a1 = 'Bölüm 12', arrow = '→', a2 = 'Bölüm 22';
        const w1 = measure(g, a1, size, wt), wa = measure(g, arrow, size, 700), w2 = measure(g, a2, size, wt);
        const gap1 = 18;
        const total = w1 + gap1 + wa + gap1 + w2;
        let x0 = X - total / 2;
        g.save();
        g.globalAlpha *= l2.a; g.translate(0, l2.dy);
        txt(g, a1, x0, 484, { size, weight: wt, color: TXT });
        txt(g, arrow, x0 + w1 + gap1, 484, { size, weight: 700, color: SUB });
        const pp = clamp((t - v.hard.press) / 0.32);
        const pop = pp > 0 && pp < 1 ? 1 + 0.22 * Math.sin(Math.PI * pp) : 1;
        const x2 = x0 + w1 + gap1 + wa + gap1;
        g.translate(x2 + w2 / 2, 484 - 16); g.scale(pop, pop); g.translate(-(x2 + w2 / 2), -(484 - 16));
        if (t >= v.hard.press) { g.shadowColor = rgba(RED, 0.7); g.shadowBlur = 24; }
        txt(g, a2, x2, 484, { size, weight: wt, color: RED });
        g.restore();
      }
      const l3 = el(t, H.line3, 0.28, 0.18, 22, -14);
      txt(g, '10 bölüm ileri,', X, 1462 + l3.dy, { size: 44, weight: 600, color: SUB, align: 'center', alpha: l3.a });
      txt(g, 'tek fazladan tüp.', X, 1518 + l3.dy, { size: 44, weight: 600, color: SUB, align: 'center', alpha: l3.a });
    } else {
      kicker(g, t, H.kicker, X, 290, 'ZOR MOD', RED, 'left', 6, 'zap', RED);
      const s = el(t, H.h1, 0.26, 0.18, 0, 0);
      if (s.a > 0.001) {
        g.save();
        g.globalAlpha *= s.a;
        const sc = 0.9 + 0.1 * spring(s.p);
        g.translate(X, 424); g.scale(sc, sc);
        txt(g, 'Zor Mod.', 0, 0, { size: 138, weight: 800, color: TXT });
        g.restore();
      }
      const l2 = el(t, H.line2, 0.26, 0.18, 20, -14);
      if (l2.a > 0.001) {
        const size = 54, wt = 800;
        const a1 = 'Bölüm 12', arrow = '→', a2 = 'Bölüm 22';
        const w1 = measure(g, a1, size, wt), wa = measure(g, arrow, size, 700), w2 = measure(g, a2, size, wt);
        const gap1 = 20;
        g.save();
        g.globalAlpha *= l2.a; g.translate(0, l2.dy);
        const y = 524;
        txt(g, a1, X, y, { size, weight: wt, color: TXT });
        txt(g, arrow, X + w1 + gap1, y, { size, weight: 700, color: SUB });
        const pp = clamp((t - v.hard.press) / 0.32);
        const pop = pp > 0 && pp < 1 ? 1 + 0.2 * Math.sin(Math.PI * pp) : 1;
        const x2 = X + w1 + gap1 + wa + gap1;
        g.translate(x2 + w2 / 2, y - 18); g.scale(pop, pop); g.translate(-(x2 + w2 / 2), -(y - 18));
        if (t >= v.hard.press) { g.shadowColor = rgba(RED, 0.65); g.shadowBlur = 26; }
        txt(g, a2, x2, y, { size, weight: wt, color: RED });
        g.restore();
      }
      const l3 = el(t, H.line3, 0.28, 0.18, 22, -14);
      txt(g, '10 bölüm ileri, tek fazladan tüp.', X, 606 + l3.dy, { size: 38, weight: 600, color: SUB, alpha: l3.a });
      // two stat cards
      const cards = [
        { span: H.card1, label: 'NORMAL BÖLÜM', value: '12 puan', color: TXT, border: THEME.border },
        { span: H.card2, label: 'ZOR MOD', value: '28 puan', color: RED, border: rgba(RED, 0.6) },
      ];
      cards.forEach((c, i) => {
        if (!c.span) return;
        const cs = el(t, c.span, 0.28, 0.18, 26, -14);
        if (cs.a <= 0.001) return;
        const cw = 334, chh = 116, x = X + i * (cw + 20), y = 668;
        g.save();
        g.globalAlpha *= cs.a;
        g.translate(0, cs.dy);
        fillRR(g, x, y, cw, chh, 20, THEME.panel);
        strokeRR(g, x, y, cw, chh, 20, c.border, 1.5);
        txt(g, c.label, x + 26, y + 42, { size: 18, weight: 700, color: i === 1 ? '#F87171' : SUB, ls: 2.5 });
        txt(g, c.value, x + 26, y + 92, { size: 44, weight: 800, color: c.color });
        g.restore();
      });
    }
  }

  // ---------------- HARD SOLVE ----------------
  if (t >= SC.solve[0] - 0.05 && t < SC.win[0] + 0.3) {
    const S = T.solve;
    const hd = v.hard.moves;
    const comps = hd.filter((m) => m.completes && t >= m.tArrive);
    const cc = comps.length ? comps[comps.length - 1] : null;
    const popC = cc ? 1 + 0.14 * Math.sin(Math.PI * clamp((t - cc.tArrive) / 0.26)) : 1;
    const pips = (g2, x0, cy, r, gapW) => {
      for (let i = 0; i < 7; i++) {
        const px = x0 + i * (r * 2 + gapW);
        if (i < comps.length) {
          const c = LIQUID[comps[i].tubeColor % LIQUID.length];
          const d = t - comps[i].tArrive;
          const pop = d < 0.26 ? 1 + 0.35 * Math.sin(Math.PI * d / 0.26) : 1;
          circle(g2, px, cy, r * pop, c);
          g2.beginPath(); g2.arc(px, cy, r * pop, 0, TAU); g2.strokeStyle = shade(c, 1.3); g2.lineWidth = 2; g2.stroke();
        } else {
          circle(g2, px, cy, r, 'rgba(255,255,255,0.07)');
          g2.beginPath(); g2.arc(px, cy, r, 0, TAU); g2.strokeStyle = THEME.border; g2.lineWidth = 2; g2.stroke();
        }
      }
    };
    if (vert) {
      kicker(g, t, S.kicker, X, 292, 'BÖLÜM 22 · HARD', RED, 'center');
      drawWords(g, [{ s: '7', c: GOLD }, { s: 'renk.', c: TXT }], X, 404, 108, 800, t, S.h1a, 0.07, 'center');
      drawWords(g, [{ s: '2', c: GOLD }, { s: 'boş', c: TXT }, { s: 'tüp.', c: TXT }], X, 502, 108, 800, t, S.h1b, 0.07, 'center');
      const s = el(t, S.counter, 0.26, 0.18, 22, -14);
      if (s.a > 0.001) {
        g.save();
        g.globalAlpha *= s.a; g.translate(0, s.dy);
        pips(g, X - (7 * 22 + 6 * 14) / 2 + 11, 1444, 11, 14);
        g.save();
        g.translate(X, 1530); g.scale(popC, popC);
        txt(g, `${comps.length}/7`, 0, 0, { size: 92, weight: 800, color: GOLD, align: 'center' });
        g.restore();
        txt(g, 'renk tamam', X + 104, 1522, { size: 34, weight: 600, color: SUB });
        g.restore();
      }
    } else {
      kicker(g, t, S.kicker, X, 290, 'BÖLÜM 22 · HARD', RED);
      drawWords(g, [{ s: '7', c: GOLD }, { s: 'renk.', c: TXT }], X, 425, 120, 800, t, S.h1a, 0.07, 'left');
      drawWords(g, [{ s: '2', c: GOLD }, { s: 'boş', c: TXT }, { s: 'tüp.', c: TXT }], X, 552, 120, 800, t, S.h1b, 0.07, 'left');
      const s = el(t, S.sub, 0.26, 0.18, 22, -14);
      txt(g, 'Normal bölümde 5 renk, 1 boş tüp.', X, 634 + s.dy, { size: 36, weight: 600, color: SUB, alpha: s.a });
      const c = el(t, S.counter, 0.26, 0.18, 22, -14);
      if (c.a > 0.001) {
        g.save();
        g.globalAlpha *= c.a; g.translate(0, c.dy);
        txt(g, 'RENK TAMAM', X, 722, { size: 22, weight: 700, color: SUB, ls: 5 });
        g.save();
        g.translate(X, 850); g.scale(popC, popC);
        txt(g, `${comps.length}/7`, 0, 0, { size: 128, weight: 800, color: GOLD });
        g.restore();
        const nw = measure(g, '7/7', 128, 800);
        pips(g, X + nw + 34 + 15, 850 - 46, 15, 16);
        g.restore();
      }
    }
  }

  // ---------------- WIN / PUNCHLINE ----------------
  if (t >= SC.win[0] - 0.05 && t < SC.outro[0] + 0.25) {
    const Wt = T.win;
    const wm = v.win;
    const count = Math.round(wm.pointTotal * easeOutCubic(clamp((t - Wt.h1[0]) / 0.5)));
    if (vert) {
      kicker(g, t, Wt.kicker, X, 294, 'ZOR MOD ÖDÜLÜ', GOLD, 'center');
      const hp = el(t, Wt.h1, 0.24, 0.18, 0, 0);
      if (hp.a > 0.001) {
        g.save(); g.globalAlpha *= hp.a;
        const sc = 0.88 + 0.12 * spring(hp.p);
        g.translate(X, 448); g.scale(sc, sc);
        txt(g, `${count} puan.`, 0, 0, { size: 158, weight: 800, color: GOLD, align: 'center' });
        g.restore();
      }
      const l2 = el(t, Wt.line2, 0.26, 0.16, 18, -12);
      txt(g, 'Normal bölümde 17.', X, 1464 + l2.dy, { size: 42, weight: 600, color: SUB, align: 'center', alpha: l2.a });
      drawWords(g, [{ s: 'Aynı', c: TXT }, { s: 'hamle,', c: TXT }, { s: 'iki', c: GOLD }, { s: 'kat', c: GOLD }, { s: 'puan.', c: GOLD }], X, 1528, fitSize(g, 'Aynı hamle, iki kat puan.', 960, 54, 800), 800, t, Wt.line3, 0.06, 'center', 960);
      // keep baseline-slide out for word line:
    } else {
      kicker(g, t, Wt.kicker, X, 282, 'ZOR MOD ÖDÜLÜ', GOLD);
      const hp = el(t, Wt.h1, 0.24, 0.18, 0, 0);
      if (hp.a > 0.001) {
        g.save(); g.globalAlpha *= hp.a;
        const sc = 0.88 + 0.12 * spring(hp.p);
        g.translate(X, 464); g.scale(sc, sc);
        txt(g, `${count} puan.`, 0, 0, { size: 172, weight: 800, color: GOLD });
        g.restore();
      }
      const l2 = el(t, Wt.line2, 0.26, 0.16, 20, -12);
      txt(g, 'Normal bölümde 17.', X, 548 + l2.dy, { size: 44, weight: 600, color: SUB, alpha: l2.a });
      drawWords(g, [{ s: 'Aynı', c: TXT }, { s: 'hamle,', c: TXT }, { s: 'iki', c: GOLD }, { s: 'kat', c: GOLD }, { s: 'puan.', c: GOLD }], X, 676, 68, 800, t, Wt.line3, 0.06, 'left', 820);
    }
  }
}

// =====================================================================================
//  MAIN FRAME
// =====================================================================================
function draw(t) {
  const v = TL;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  drawBackground(ctx, t, true);
  drawAmbient(ctx, t);

  const SC = v.scenes;
  if (t < SC.splash[1]) {
    drawSplash(ctx, t);
  }
  if (t >= SC.splash[1] - 0.02 && t < SC.outro[0] + 0.25) {
    const st = computeState(Math.max(0, t));
    drawPhone(ctx, t, st);
    // small focus dim on text side during win (keeps the modal the star)
    drawGameText(ctx, t);
  }
  if (t >= SC.outro[0] - 0.04) drawOutro(ctx, t);

  // subtle vignette for polish
  const vg = ctx.createRadialGradient(v.width / 2, v.height / 2, Math.min(v.width, v.height) * 0.45, v.width / 2, v.height / 2, Math.max(v.width, v.height) * 0.78);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, v.width, v.height);

  if (DEBUG_BANDS) drawDebugBands();
}

function drawDebugBands() {
  const W = TL.width, H = TL.height;
  if (TL.layout !== 'vertical') return;
  ctx.save();
  ctx.fillStyle = 'rgba(255,0,0,0.28)';
  ctx.fillRect(0, 0, W, 250);
  ctx.fillRect(0, 1536, W, H - 1536);
  ctx.fillRect(W - 140, H / 2, 140, H / 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
  ctx.strokeRect(0, 250, W, 1536 - 250);
  ctx.restore();
}

window.renderAt = (t) => { draw(t); return true; };
window.captureAt = (t) => { draw(t); return canvas.toDataURL('image/png'); };
window.setDebugBands = (b) => { DEBUG_BANDS = !!b; };

async function init() {
  const [tlRes, lvRes] = await Promise.all([fetch('timeline.json'), fetch('levels.json')]);
  const tlAll = await tlRes.json();
  const lv = await lvRes.json();
  TL = tlAll.variants[VARIANT];
  BOARDS = { normal: lv.normal.tubes, hard: lv.hard.tubes };
  canvas.width = TL.width; canvas.height = TL.height;
  canvas.style.width = TL.width + 'px'; canvas.style.height = TL.height + 'px';
  await new Promise((res, rej) => { const img = new Image(); img.onload = () => { ICON = img; res(); }; img.onerror = rej; img.src = 'icon.png'; });
  draw(0);
  window.READY = true;
}
init().catch((e) => { window.INIT_ERROR = String(e && e.stack || e); });

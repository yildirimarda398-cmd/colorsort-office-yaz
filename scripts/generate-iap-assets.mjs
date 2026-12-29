#!/usr/bin/env node
// Renk Sıralama — App Store Connect IAP görselleri (harici bağımlılık yok, saf Node ESM).
//
// Üretilen dosyalar (assets/appstore-iap/, hepsi 8-bit RGB PNG — colorType 2, alfa/şeffaflık YOK):
//   iap_gold_250_1024.png     → 1024x1024  "+250" altın paketi  (com.colorsortpro.coins_250)
//   iap_gold_600_1024.png     → 1024x1024  "+600" altın paketi  (com.colorsortpro.coins_750)
//   iap_gold_1000_1024.png    → 1024x1024  "+1000" altın paketi (com.colorsortpro.coins_2000)
//   iap_noads_1024.png        → 1024x1024  reklamsız (kalkan + taç) görseli (com.colorsortpro.remove_ads)
//   review_store_1290x2796.png → 1290x2796 Review için yardımcı görsel
//       - assets/store/*.png veya assets/images/{store,screenshot,review}*.png varsa oranı bozmadan
//         (contain) koyu lacivert tuvale ortalar.
//       - Yoksa koyu lacivert temalı placeholder Review görseli üretir.
//
// NOT: "com.colorsortpro.gold500" / Altin 500 için bilinçli olarak dosya ÜRETİLMEZ.
//
// Kullanım: node scripts/generate-iap-assets.mjs
// Çıktı klasörü git'e eklenmeden önce gözle kontrol edilebilir; script commit atmaz.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'assets', 'appstore-iap');
const ICON_PATH = path.join(ROOT, 'assets', 'images', 'icon.png');

// ---------------------------------------------------------------------------
// Tema renkleri — game/themes.ts (night) ve components/sheets/ShopSheet.tsx ile aynı
// ---------------------------------------------------------------------------
const C = {
  bg: [11, 16, 32], // #0B1020 koyu lacivert arka plan
  panel: [19, 26, 48], // #131A30
  border: [37, 48, 82], // #253052
  glow: [38, 62, 130], // lacivert ışıma
  gold: [250, 204, 21], // #FACC15
  goldLight: [253, 224, 71], // #FDE047
  goldPale: [254, 249, 195], // #FEF9C3
  goldDeep: [202, 138, 4],
  bronze: [161, 98, 7],
  ink: [6, 9, 18],
  white: [248, 250, 252], // #F8FAFC
  muted: [148, 163, 184], // #94A3B8
  red: [239, 68, 68],
  blue: [59, 130, 246],
  green: [34, 197, 94],
};

// Altın yazı gradyanı (yukarıdan aşağı)
const GOLD_TEXT = [
  [0, C.goldPale],
  [0.42, C.goldLight],
  [0.72, C.gold],
  [1, [217, 155, 6]],
];

// ---------------------------------------------------------------------------
// Küçük yardımcılar
// ---------------------------------------------------------------------------
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

function makeCanvas(w, h) {
  return { w, h, rgb: Buffer.alloc(w * h * 3) };
}

function blend(c, x, y, r, g, b, a) {
  if (a <= 0 || x < 0 || y < 0 || x >= c.w || y >= c.h) return;
  if (a > 1) a = 1;
  const i = (y * c.w + x) * 3;
  c.rgb[i] = Math.round(c.rgb[i] + (clamp01(r / 255) * 255 - c.rgb[i]) * a);
  c.rgb[i + 1] = Math.round(c.rgb[i + 1] + (clamp01(g / 255) * 255 - c.rgb[i + 1]) * a);
  c.rgb[i + 2] = Math.round(c.rgb[i + 2] + (clamp01(b / 255) * 255 - c.rgb[i + 2]) * a);
}

function gradientFn(stops, y0, y1) {
  return (y) => {
    const t = clamp01((y - y0) / (y1 - y0));
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        const [t0, c0] = stops[i - 1];
        const [t1, c1] = stops[i];
        return mix(c0, c1, (t - t0) / (t1 - t0 || 1));
      }
    }
    return stops[stops.length - 1][1];
  };
}

// ---------------------------------------------------------------------------
// SDF'ler (piksel cinsinden, içerisi negatif)
// ---------------------------------------------------------------------------
const sdCircle = (px, py, cx, cy, r) => Math.hypot(px - cx, py - cy) - r;

const sdRoundBox = (px, py, cx, cy, hx, hy, r) => {
  const qx = Math.abs(px - cx) - hx + r;
  const qy = Math.abs(py - cy) - hy + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};

const sdEllipse = (px, py, cx, cy, rx, ry) => {
  const dx = (px - cx) / rx;
  const dy = (py - cy) / ry;
  return (Math.hypot(dx, dy) - 1) * Math.min(rx, ry);
};

function sdTriangle(px, py, a, b, c) {
  const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (cr < 0) {
    const t = b;
    b = c;
    c = t;
  }
  const edge = (p, q) => {
    const ex = q[0] - p[0];
    const ey = q[1] - p[1];
    const len = Math.hypot(ex, ey) || 1;
    return (ex * (py - p[1]) - ey * (px - p[0])) / len;
  };
  const m = Math.min(edge(a, b), edge(b, c), edge(c, a));
  return -m;
}

// 5 köşeli yıldız (iq'nin sdStar'ı)
function sdStar(px, py, cx, cy, r, n = 5, m = 2.4) {
  let x = px - cx;
  let y = py - cy;
  const an = Math.PI / n;
  const en = Math.PI / m;
  const acs = Math.cos(an);
  const asn = Math.sin(an);
  const ecs = Math.cos(en);
  const esn = Math.sin(en);
  const bn = (((Math.atan2(x, y) % (2 * an)) + 2 * an) % (2 * an)) - an;
  const len = Math.hypot(x, y);
  x = len * Math.cos(bn);
  y = len * Math.abs(Math.sin(bn));
  x -= r * acs;
  y -= r * asn;
  const cl = Math.max(0, Math.min((r * asn) / esn, -(x * ecs + y * esn)));
  x += ecs * cl;
  y += esn * cl;
  return Math.hypot(x, y) * (x < 0 ? -1 : 1);
}

// 4 köşeli parıltı
function sdSparkle(px, py, cx, cy, r) {
  const x = Math.abs(px - cx) / r;
  const y = Math.abs(py - cy) / r;
  return (Math.sqrt(x) + Math.sqrt(y) - 1) * r * 0.5;
}

// ---------------------------------------------------------------------------
// Dolgu & efektler
// ---------------------------------------------------------------------------
function fillSDF(c, bbox, sdf, colorFn, opacity = 1, soft = 1) {
  const x0 = Math.max(0, Math.floor(bbox.x0));
  const x1 = Math.min(c.w - 1, Math.ceil(bbox.x1));
  const y0 = Math.max(0, Math.floor(bbox.y0));
  const y1 = Math.min(c.h - 1, Math.ceil(bbox.y1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const d = sdf(px, py);
      if (d > soft * 0.5 + 0.5) continue;
      const cov = clamp01(0.5 - d / soft);
      if (cov <= 0) continue;
      const col = colorFn(px, py);
      const a = cov * opacity * (col.length > 3 ? col[3] : 1);
      if (a <= 0) continue;
      blend(c, x, y, col[0], col[1], col[2], a);
    }
  }
}

function paintBackground(c, opts = {}) {
  const { glowCy = 0.42, strength = 1, vignette = 0.5, glowColor = C.glow } = opts;
  const w = c.w;
  const h = c.h;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x / w - 0.5;
      const dy = y / h - 0.5;
      const d = Math.hypot(dx * (w / h > 1.2 ? 1.6 : 1.05), dy - (glowCy - 0.5)) / 0.6;
      const g = Math.exp(-d * d * 2.0) * strength;
      const re = Math.hypot(dx, dy) / 0.72;
      const v = 1 - vignette * smoothstep(0.5, 1.02, re);
      const i = (y * w + x) * 3;
      c.rgb[i] = Math.round(clamp01((C.bg[0] + glowColor[0] * g) / 255) * 255 * v);
      c.rgb[i + 1] = Math.round(clamp01((C.bg[1] + glowColor[1] * g) / 255) * 255 * v);
      c.rgb[i + 2] = Math.round(clamp01((C.bg[2] + glowColor[2] * g) / 255) * 255 * v);
    }
  }
}

function glowBlob(c, cx, cy, radius, color, alpha) {
  const x0 = Math.max(0, Math.floor(cx - radius * 2));
  const x1 = Math.min(c.w - 1, Math.ceil(cx + radius * 2));
  const y0 = Math.max(0, Math.floor(cy - radius * 2));
  const y1 = Math.min(c.h - 1, Math.ceil(cy + radius * 2));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / radius;
      const a = Math.exp(-d * d * 2.4) * alpha;
      if (a < 0.004) continue;
      blend(c, x, y, color[0], color[1], color[2], a);
    }
  }
}

function softShadow(c, cx, cy, rx, ry, alpha) {
  const x0 = Math.max(0, Math.floor(cx - rx * 1.6));
  const x1 = Math.min(c.w - 1, Math.ceil(cx + rx * 1.6));
  const y0 = Math.max(0, Math.floor(cy - ry * 2.4));
  const y1 = Math.min(c.h - 1, Math.ceil(cy + ry * 2.4));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      const k = Math.hypot(dx, dy);
      const a = Math.exp(-Math.pow(Math.max(0, k - 0.55) * 2.1, 2)) * alpha;
      if (a < 0.004) continue;
      blend(c, x, y, C.ink[0], C.ink[1], C.ink[2], a);
    }
  }
}

function glassRings(c, cx, cy, radii, color, alpha, thickness = 2) {
  for (const r of radii) {
    fillSDF(
      c,
      { x0: cx - r - 4, y0: cy - r - 4, x1: cx + r + 4, y1: cy + r + 4 },
      (px, py) => Math.abs(sdCircle(px, py, cx, cy, r)) - thickness,
      () => [color[0], color[1], color[2], alpha]
    );
  }
}

// ---------------------------------------------------------------------------
// Gömülü 5x7 bitmap font (rounded-box SDF ile pürüzsüz çizilir)
// ---------------------------------------------------------------------------
const FONT = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
};

const textUnits = (text, spacing = 1) => {
  const n = [...String(text)].length;
  return n * (5 + spacing) - spacing;
};

function drawText(c, text, opts) {
  const {
    cx,
    cy,
    cell,
    spacing = 1,
    gradient = GOLD_TEXT,
    outline = 0,
    outlineColor = [74, 48, 8],
    shadow = 0,
    shadowAlpha = 0.55,
    shadowColor = C.ink,
    opacity = 1,
  } = opts;
  const chars = [...String(text).toUpperCase()];
  if (!chars.length) return;
  const advance = (5 + spacing) * cell;
  const totalW = advance * chars.length - spacing * cell;
  const startX = cx - totalW / 2;
  const startY = cy - 3.5 * cell;
  const grad =
    typeof gradient === 'function' ? gradient : gradientFn(gradient, startY, startY + 7 * cell);
  const half = cell * 0.46;
  const rad = Math.min(cell * 0.22, half);

  chars.forEach((ch, i) => {
    const rows = FONT[ch];
    if (!rows) return;
    const gx = startX + i * advance;
    const boxes = [];
    for (let r = 0; r < 7; r++) {
      for (let k = 0; k < 5; k++) {
        if (rows[r][k] === '1') boxes.push([gx + (k + 0.5) * cell, startY + (r + 0.5) * cell]);
      }
    }
    if (!boxes.length) return;
    const sdf = (px, py) => {
      let d = Infinity;
      for (const [bx, by] of boxes) {
        const qx = Math.abs(px - bx) - half + rad;
        const qy = Math.abs(py - by) - half + rad;
        const v =
          Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
        if (v < d) d = v;
      }
      return d;
    };
    const pad = Math.max(outline + shadow, cell * 0.5) + 6;
    const bbox = {
      x0: gx - pad,
      y0: startY - pad,
      x1: gx + 5 * cell + pad,
      y1: startY + 7 * cell + pad,
    };
    if (shadow > 0) {
      const off = shadow * 0.6;
      const blur = Math.max(2, shadow * 1.1);
      fillSDF(
        c,
        { x0: bbox.x0 + off, y0: bbox.y0 + off, x1: bbox.x1 + off, y1: bbox.y1 + off },
        (px, py) => sdf(px - off, py - off),
        () => [shadowColor[0], shadowColor[1], shadowColor[2], shadowAlpha],
        opacity,
        blur
      );
    }
    if (outline > 0) {
      fillSDF(c, bbox, (px, py) => sdf(px, py) - outline, () => outlineColor, opacity);
    }
    fillSDF(c, bbox, sdf, (px, py) => grad(py), opacity);
  });
}

// ---------------------------------------------------------------------------
// Çizim parçaları: altın yığını, kalkan + taç, parıltılar, ikon
// ---------------------------------------------------------------------------
function drawCoinStack(c, cx, topCy, rx, count = 3) {
  const ry = rx * 0.3;
  const thick = rx * 0.19;
  const step = thick * 0.92;

  softShadow(c, cx, topCy + (count - 1) * step + thick + ry * 0.75, rx * 1.12, ry * 0.85, 0.55);

  for (let i = count - 1; i >= 0; i--) {
    const r = rx * (1 - i * 0.055);
    const cy = topCy + i * step;
    const bodyCy = cy + thick;
    const sdTop = (px, py) => sdEllipse(px, py, cx, cy, r, ry);
    const sdBody = (px, py) => sdEllipse(px, py, cx, bodyCy, r, ry);

    // Yandan görünen kalınlık (üst elipsin dışında kalan gövde)
    fillSDF(
      c,
      { x0: cx - r - 4, y0: cy, x1: cx + r + 4, y1: bodyCy + ry + 4 },
      (px, py) => Math.max(sdBody(px, py), -sdTop(px, py)),
      (px) => {
        const lx = clamp01((px - cx) / r, -1, 1);
        const light = clamp01(0.55 - lx * 0.45);
        return mix([104, 62, 6], [214, 150, 12], light);
      }
    );

    // Üst yüz
    fillSDF(c, { x0: cx - r - 4, y0: cy - ry - 4, x1: cx + r + 4, y1: cy + ry + 4 }, sdTop, (px, py) => {
      const lx = (px - cx) / r;
      const ly = (py - cy) / ry;
      const e = Math.hypot(lx, ly);
      const light = clamp01(0.54 - lx * 0.34 - ly * 0.28);
      let col = mix([224, 160, 12], C.goldPale, Math.pow(light, 1.35));
      // iç kabartma halkası
      const ring = Math.exp(-Math.pow((e - 0.64) / 0.045, 2)) * 0.45;
      col = mix(col, [176, 116, 8], ring);
      // dış kenar (rim)
      const rim = clamp01((e - 0.84) / 0.08) * 0.9;
      col = mix(col, C.bronze, rim);
      // parlama
      const hl = Math.exp(-(Math.pow((lx + 0.4) / 0.16, 2) + Math.pow((ly + 0.34) / 0.2, 2)));
      col = mix(col, [255, 255, 255], hl * 0.5);
      return col;
    });
  }
}

function drawSparkle(c, cx, cy, r, color = C.goldLight, alpha = 0.95) {
  fillSDF(
    c,
    { x0: cx - r - 2, y0: cy - r - 2, x1: cx + r + 2, y1: cy + r + 2 },
    (px, py) => sdSparkle(px, py, cx, cy, r),
    () => [color[0], color[1], color[2], alpha]
  );
}

function shieldSDF(px, py, cx, topY, w, h) {
  const hw = w / 2;
  const ny = (py - topY) / h;
  let f;
  if (ny < 0.56) f = 1;
  else {
    const t = clamp01((ny - 0.56) / 0.44);
    f = Math.sqrt(Math.max(0, 1 - t * t * t * t * 0.98));
    // hafif sivri uç
    f = Math.min(f, Math.pow(Math.max(0, 1 - Math.pow(t * 0.995, 2.4)), 0.52));
  }
  return Math.max(Math.abs(px - cx) - hw * f, topY - py, py - (topY + h));
}

function crownSDF(px, py, cx, topY, W, H) {
  const baseY = topY + 0.64 * H;
  let d = sdRoundBox(px, py, cx, topY + 0.8 * H, W / 2, 0.2 * H, 0.05 * H);
  d = Math.min(
    d,
    sdTriangle(px, py, [cx - 0.5 * W, baseY], [cx - 0.34 * W, topY + 0.05 * H], [cx - 0.16 * W, baseY])
  );
  d = Math.min(
    d,
    sdTriangle(px, py, [cx - 0.16 * W, baseY], [cx, topY], [cx + 0.16 * W, baseY])
  );
  d = Math.min(
    d,
    sdTriangle(px, py, [cx + 0.16 * W, baseY], [cx + 0.34 * W, topY + 0.05 * H], [cx + 0.5 * W, baseY])
  );
  const br = 0.085 * H;
  d = Math.min(d, sdCircle(px, py, cx - 0.34 * W, topY + 0.05 * H, br));
  d = Math.min(d, sdCircle(px, py, cx, topY, br));
  d = Math.min(d, sdCircle(px, py, cx + 0.34 * W, topY + 0.05 * H, br));
  return d;
}

// ---------------------------------------------------------------------------
// PNG okuma/yazma (bağımlılıksız)
// ---------------------------------------------------------------------------
function readPng(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error(`${file}: PNG değil`);
  let off = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (data[12] !== 0) throw new Error('Interlaced PNG desteklenmiyor');
    } else if (type === 'IDAT') idat.push(data);
    off += 12 + len;
  }
  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Desteklenmeyen PNG biçimi: bitDepth=${bitDepth}, colorType=${colorType}`);
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);
  let cur = Buffer.alloc(stride);
  const paeth = (a, b, cc) => {
    const p = a + b - cc;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - cc);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : cc;
  };
  for (let y = 0; y < height; y++) {
    const ft = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const rv = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev[x];
      const cc = x >= bpp ? prev[x - bpp] : 0;
      const val =
        ft === 0
          ? rv
          : ft === 1
            ? a + rv
            : ft === 2
              ? b + rv
              : ft === 3
                ? (a + b) >> 1
                : paeth(a, b, cc) + rv;
      cur[x] = val & 255;
    }
    for (let x = 0; x < width; x++) {
      const si = x * bpp;
      const di = (y * width + x) * 4;
      out[di] = cur[si];
      out[di + 1] = cur[si + 1];
      out[di + 2] = cur[si + 2];
      out[di + 3] = bpp === 4 ? cur[si + 3] : 255;
    }
    const tmp = prev;
    prev = cur;
    cur = tmp;
  }
  return { width, height, rgba: out };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

/** Alfasız (colorType 2 / RGB) PNG yazar. */
function writeRgbPng(file, width, height, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB (alfa yok)
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filtre yok
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(file, png);
}

/** Dosyanın gerçek IHDR bilgisini okur (doğrulama için). */
function inspectPng(file) {
  const buf = fs.readFileSync(file);
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < 8; i++) {
    if (buf[i] !== sig[i]) throw new Error(`${path.basename(file)}: PNG imzası geçersiz`);
  }
  let off = 8;
  let info = null;
  let hasTRNS = false;
  let sawIEND = false;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    if (type === 'IHDR') {
      info = {
        width: buf.readUInt32BE(off + 8),
        height: buf.readUInt32BE(off + 12),
        bitDepth: buf[off + 16],
        colorType: buf[off + 17],
        interlace: buf[off + 20],
        size: buf.length,
      };
    } else if (type === 'tRNS') hasTRNS = true;
    else if (type === 'IEND') {
      sawIEND = true;
      break;
    }
    off += 12 + len;
  }
  if (!info || !sawIEND) throw new Error(`${path.basename(file)}: bozuk PNG`);
  return { ...info, hasTRNS };
}

// ---------------------------------------------------------------------------
// Görsel çizimleri
// ---------------------------------------------------------------------------
const SIZE = 1024;

function drawGoldPack(coins) {
  const c = makeCanvas(SIZE, SIZE);
  paintBackground(c, { glowCy: 0.4, strength: 1.05 });

  // Arka plan süsleri
  glassRings(c, SIZE * 0.5, SIZE * 0.42, [SIZE * 0.36, SIZE * 0.47, SIZE * 0.58], [120, 150, 230], 0.07, 2);
  glowBlob(c, SIZE * 0.5, SIZE * 0.78, SIZE * 0.36, [250, 204, 21], 0.16);
  glowBlob(c, SIZE * 0.2, SIZE * 0.16, SIZE * 0.3, [70, 110, 220], 0.18);
  glowBlob(c, SIZE * 0.84, SIZE * 0.3, SIZE * 0.26, [250, 204, 21], 0.1);

  // Altın yığını (alt orta)
  drawCoinStack(c, SIZE * 0.5, SIZE * 0.7, SIZE * 0.255, 3);

  // Büyük "+250" yazısı
  const label = `+${coins}`;
  const units = textUnits(label);
  const cell = (SIZE * 0.78) / units;
  drawText(c, label, {
    cx: SIZE * 0.5,
    cy: SIZE * 0.36,
    cell,
    gradient: GOLD_TEXT,
    outline: cell * 0.16,
    outlineColor: [64, 42, 6],
    shadow: cell * 0.2,
    shadowAlpha: 0.5,
  });

  // Parıltılar
  drawSparkle(c, SIZE * 0.17, SIZE * 0.2, SIZE * 0.045, C.goldPale, 0.9);
  drawSparkle(c, SIZE * 0.85, SIZE * 0.17, SIZE * 0.03, C.goldLight, 0.85);
  drawSparkle(c, SIZE * 0.8, SIZE * 0.61, SIZE * 0.038, C.goldLight, 0.8);
  drawSparkle(c, SIZE * 0.12, SIZE * 0.66, SIZE * 0.026, C.goldPale, 0.7);

  return c;
}

function drawNoAds() {
  const c = makeCanvas(SIZE, SIZE);
  paintBackground(c, { glowCy: 0.4, strength: 1.0 });

  glassRings(c, SIZE * 0.5, SIZE * 0.42, [SIZE * 0.37, SIZE * 0.5], [120, 150, 230], 0.07, 2);
  glowBlob(c, SIZE * 0.5, SIZE * 0.42, SIZE * 0.38, [250, 204, 21], 0.14);
  glowBlob(c, SIZE * 0.82, SIZE * 0.18, SIZE * 0.28, [70, 110, 220], 0.16);

  const cx = SIZE * 0.5;
  const topY = SIZE * 0.135;
  const w = SIZE * 0.56;
  const h = SIZE * 0.64;

  softShadow(c, cx, topY + h + 14, w * 0.52, 46, 0.5);

  // Diş kalkan (altın çerçeve)
  const shieldGrad = gradientFn(
    [
      [0, C.goldPale],
      [0.35, C.goldLight],
      [0.7, C.gold],
      [1, [196, 132, 6]],
    ],
    topY,
    topY + h
  );
  fillSDF(
    c,
    { x0: cx - w / 2 - 8, y0: topY - 8, x1: cx + w / 2 + 8, y1: topY + h + 8 },
    (px, py) => shieldSDF(px, py, cx, topY, w, h),
    (px, py) => {
      const base = shieldGrad(py);
      // sol-üst köşe parlaması
      const sh = clamp01(1 - (px - (cx - w / 2)) / (w * 0.55)) * 0.25;
      return mix(base, [255, 255, 255], sh);
    }
  );

  // İç kalkan (koyu lacivert)
  const iw = w * 0.87;
  const iTop = topY + h * 0.055;
  const ih = h * 0.885;
  fillSDF(
    c,
    { x0: cx - iw / 2 - 4, y0: iTop - 4, x1: cx + iw / 2 + 4, y1: iTop + ih + 4 },
    (px, py) => shieldSDF(px, py, cx, iTop, iw, ih),
    (px, py) => {
      const t = clamp01((py - iTop) / ih);
      const base = mix([22, 32, 62], [11, 16, 32], t);
      const g = Math.exp(-Math.pow((px - cx) / (iw * 0.45), 2) - Math.pow((py - (iTop + ih * 0.42)) / (ih * 0.36), 2));
      return mix(base, [42, 58, 112], g * 0.55);
    }
  );

  // Taç
  const cw = w * 0.46;
  const ch = h * 0.34;
  const cTop = topY + h * 0.27;
  fillSDF(
    c,
    { x0: cx - cw * 0.7 - 10, y0: cTop - 12, x1: cx + cw * 0.7 + 10, y1: cTop + ch + 12 },
    (px, py) => crownSDF(px, py, cx, cTop, cw, ch),
    (px, py) => {
      const t = clamp01((py - cTop) / ch);
      const col = gradientFn(
        [
          [0, C.goldPale],
          [0.4, C.goldLight],
          [0.78, C.gold],
          [1, [205, 142, 8]],
        ],
        cTop,
        cTop + ch
      )(py);
      const hl = Math.exp(-Math.pow((px - (cx - cw * 0.12)) / (cw * 0.3), 2)) * (1 - t) * 0.22;
      return mix(col, [255, 255, 255], hl);
    }
  );
  // Taçtaki mücevherler (oyunun sıvı paletinden)
  const jewelY = cTop + ch * 0.8;
  const jewelR = cw * 0.075;
  [
    [-0.26, C.red],
    [0, C.blue],
    [0.26, C.green],
  ].forEach(([off, col]) => {
    const jx = cx + off * cw;
    fillSDF(
      c,
      { x0: jx - jewelR - 3, y0: jewelY - jewelR - 3, x1: jx + jewelR + 3, y1: jewelY + jewelR + 3 },
      (px, py) => sdCircle(px, py, jx, jewelY, jewelR),
      (px, py) => {
        const k = clamp01(1 - Math.hypot(px - jx + jewelR * 0.3, py - jewelY + jewelR * 0.3) / (jewelR * 1.6));
        return mix(mix(col, [10, 12, 22], 0.45), [255, 255, 255], k * 0.65);
      }
    );
  });

  // "NO ADS" etiketi (dil bağımsız görselin altında)
  const label = 'NO ADS';
  const lcell = (SIZE * 0.5) / textUnits(label);
  drawText(c, label, {
    cx,
    cy: SIZE * 0.86,
    cell: lcell,
    gradient: GOLD_TEXT,
    outline: lcell * 0.16,
    outlineColor: [64, 42, 6],
    shadow: lcell * 0.2,
    shadowAlpha: 0.5,
  });

  drawSparkle(c, SIZE * 0.18, SIZE * 0.24, SIZE * 0.04, C.goldPale, 0.9);
  drawSparkle(c, SIZE * 0.83, SIZE * 0.3, SIZE * 0.03, C.goldLight, 0.85);
  drawSparkle(c, SIZE * 0.8, SIZE * 0.7, SIZE * 0.034, C.goldLight, 0.75);
  drawSparkle(c, SIZE * 0.16, SIZE * 0.62, SIZE * 0.026, C.goldPale, 0.7);

  return c;
}

// --- Kaynak görsel örnekleme (alan ortalamalı) ----------
function sampleArea(src, u0, v0, u1, v1) {
  const x0 = Math.max(0, Math.floor(u0));
  const x1 = Math.min(src.width, Math.ceil(u1));
  const y0 = Math.max(0, Math.floor(v0));
  const y1 = Math.min(src.height, Math.ceil(v1));
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * src.width + x) * 4;
      const al = src.rgba[i + 3] / 255;
      r += src.rgba[i] * al;
      g += src.rgba[i + 1] * al;
      b += src.rgba[i + 2] * al;
      a += al;
      n++;
    }
  }
  if (!n) return [0, 0, 0, 0];
  return [r / n, g / n, b / n, a / n];
}

function drawImageRounded(c, src, dstX, dstY, dstW, dstH, radius) {
  const sx = src.width / dstW;
  const sy = src.height / dstH;
  for (let y = 0; y < dstH; y++) {
    for (let x = 0; x < dstW; x++) {
      const px = Math.floor(dstX) + x;
      const py = Math.floor(dstY) + y;
      if (px < 0 || py < 0 || px >= c.w || py >= c.h) continue;
      let m = 1;
      if (radius > 0) {
        const qx = Math.abs(x + 0.5 - dstW / 2) - dstW / 2 + radius;
        const qy = Math.abs(y + 0.5 - dstH / 2) - dstH / 2 + radius;
        const d =
          Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
        m = clamp01(0.5 - d);
        if (m <= 0) continue;
      }
      const [r, g, b, a] = sampleArea(src, x * sx, y * sy, (x + 1) * sx, (y + 1) * sy);
      if (a <= 0.001) continue;
      blend(c, px, py, r / a, g / a, b / a, a * m);
    }
  }
}

function findStoreImage() {
  const candidates = [];
  const storeDir = path.join(ROOT, 'assets', 'store');
  if (fs.existsSync(storeDir)) {
    for (const f of fs.readdirSync(storeDir).sort()) {
      if (/\.png$/i.test(f)) candidates.push(path.join(storeDir, f));
    }
  }
  const imgDir = path.join(ROOT, 'assets', 'images');
  if (fs.existsSync(imgDir)) {
    for (const f of fs.readdirSync(imgDir).sort()) {
      if (/^(store|screenshot|review)[^/]*\.png$/i.test(f)) candidates.push(path.join(imgDir, f));
    }
  }
  for (const file of candidates) {
    try {
      const png = readPng(file);
      return { file, png };
    } catch {
      // desteklenmeyen PNG'yi atla
    }
  }
  return null;
}

function drawReviewStore(existing) {
  const W = 1290;
  const H = 2796;
  const c = makeCanvas(W, H);
  paintBackground(c, { glowCy: 0.3, strength: 1.1, vignette: 0.55 });
  glassRings(c, W * 0.5, H * 0.3, [W * 0.34, W * 0.46], [120, 150, 230], 0.06, 3);
  glowBlob(c, W * 0.5, H * 0.26, W * 0.5, [250, 204, 21], 0.1);
  glowBlob(c, W * 0.12, H * 0.12, W * 0.4, [70, 110, 220], 0.16);
  glowBlob(c, W * 0.88, H * 0.55, W * 0.4, [70, 110, 220], 0.12);

  if (existing) {
    // Mevcut mağaza/UI görselini oranı bozmadan ortala (contain)
    const { file, png } = existing;
    const scale = Math.min(W / png.width, H / png.height);
    const dw = Math.round(png.width * scale);
    const dh = Math.round(png.height * scale);
    const dx = Math.round((W - dw) / 2);
    const dy = Math.round((H - dh) / 2);
    softShadow(c, W * 0.5, dy + dh * 0.5, dw * 0.55, dh * 0.52, 0.35);
    drawImageRounded(c, png, dx, dy, dw, dh, 0);
    console.log(`review_store_1290x2796.png → kaynak: ${path.relative(ROOT, file)} (${png.width}x${png.height}) contain ile ortalandı`);
    return c;
  }

  // --- Placeholder Review görseli ---
  console.log('review_store_1290x2796.png → mevcut mağaza/UI PNG bulunamadı, placeholder üretiliyor');

  // Uygulama ikonu
  if (fs.existsSync(ICON_PATH)) {
    const icon = readPng(ICON_PATH);
    const iconSize = 600;
    const iconX = Math.round((W - iconSize) / 2);
    const iconY = 520;
    const rad = iconSize * 0.225;
    softShadow(c, W * 0.5, iconY + iconSize + 30, iconSize * 0.5, 50, 0.55);
    drawImageRounded(c, icon, iconX, iconY, iconSize, iconSize, rad);
    // Altın çerçeve
    fillSDF(
      c,
      { x0: iconX - 24, y0: iconY - 24, x1: iconX + iconSize + 24, y1: iconY + iconSize + 24 },
      (px, py) => Math.abs(sdRoundBox(px, py, W * 0.5, iconY + iconSize / 2, iconSize / 2 + 6, iconSize / 2 + 6, rad + 6)) - 5,
      (px, py) => gradientFn(GOLD_TEXT, iconY, iconY + iconSize)(py)
    );
  } else {
    console.log('Uyarı: assets/images/icon.png bulunamadı, ikon atlanıyor.');
  }

  // Başlık
  const title = 'COLOR SORT PRO';
  const tCell = (W * 0.84) / textUnits(title);
  drawText(c, title, {
    cx: W * 0.5,
    cy: 1500,
    cell: tCell,
    gradient: GOLD_TEXT,
    outline: tCell * 0.16,
    outlineColor: [64, 42, 6],
    shadow: tCell * 0.2,
    shadowAlpha: 0.5,
  });

  // Alt başlık
  const sub = 'RENK SIRALAMA';
  const sCell = (W * 0.56) / textUnits(sub);
  drawText(c, sub, {
    cx: W * 0.5,
    cy: 1630,
    cell: sCell,
    gradient: (y) =>
      mix(C.white, C.muted, clamp01((y - 1595) / 70)),
    outline: 0,
    shadow: sCell * 0.16,
    shadowAlpha: 0.45,
  });

  // 5 yıldız
  const starR = 80;
  const starGap = 2.35 * starR;
  const starY = 1880;
  const starGrad = gradientFn(
    [
      [0, C.goldPale],
      [0.45, C.goldLight],
      [1, C.gold],
    ],
    starY - starR,
    starY + starR
  );
  for (let i = 0; i < 5; i++) {
    const sx = W * 0.5 + (i - 2) * starGap;
    softShadow(c, sx + 4, starY + 10, starR * 1.05, starR * 1.05, 0.45);
    fillSDF(
      c,
      { x0: sx - starR - 8, y0: starY - starR - 8, x1: sx + starR + 8, y1: starY + starR + 8 },
      (px, py) => sdStar(px, py, sx, starY, starR, 5, 2.4),
      (px, py) => starGrad(py)
    );
  }

  // REVIEW rozeti
  const pillW = W * 0.5;
  const pillH = 190;
  const pillY = 2250;
  fillSDF(
    c,
    { x0: W * 0.5 - pillW / 2 - 12, y0: pillY - pillH / 2 - 12, x1: W * 0.5 + pillW / 2 + 12, y1: pillY + pillH / 2 + 12 },
    (px, py) => sdRoundBox(px, py, W * 0.5, pillY, pillW / 2, pillH / 2, pillH / 2),
    () => [19, 26, 48, 0.92]
  );
  fillSDF(
    c,
    { x0: W * 0.5 - pillW / 2 - 12, y0: pillY - pillH / 2 - 12, x1: W * 0.5 + pillW / 2 + 12, y1: pillY + pillH / 2 + 12 },
    (px, py) =>
      Math.abs(sdRoundBox(px, py, W * 0.5, pillY, pillW / 2, pillH / 2, pillH / 2)) - 5,
    (px, py) => gradientFn(GOLD_TEXT, pillY - pillH / 2, pillY + pillH / 2)(py)
  );
  const rText = 'REVIEW';
  const rCell = (W * 0.34) / textUnits(rText);
  drawText(c, rText, {
    cx: W * 0.5,
    cy: pillY,
    cell: rCell,
    gradient: GOLD_TEXT,
    outline: rCell * 0.12,
    outlineColor: [64, 42, 6],
  });

  // Parıltılar
  drawSparkle(c, W * 0.14, 420, 54, C.goldPale, 0.85);
  drawSparkle(c, W * 0.87, 640, 38, C.goldLight, 0.8);
  drawSparkle(c, W * 0.86, 1400, 42, C.goldLight, 0.75);
  drawSparkle(c, W * 0.13, 1330, 30, C.goldPale, 0.7);
  drawSparkle(c, W * 0.16, 2050, 34, C.goldLight, 0.7);
  drawSparkle(c, W * 0.85, 2120, 28, C.goldPale, 0.65);

  return c;
}

// ---------------------------------------------------------------------------
// Ana akış + doğrulama tablosu
// ---------------------------------------------------------------------------
const EXPECTED = [
  { file: 'iap_gold_250_1024.png', w: 1024, h: 1024, desc: '+250 altın (coins_250)' },
  { file: 'iap_gold_600_1024.png', w: 1024, h: 1024, desc: '+600 altın (coins_750)' },
  { file: 'iap_gold_1000_1024.png', w: 1024, h: 1024, desc: '+1000 altın (coins_2000)' },
  { file: 'iap_noads_1024.png', w: 1024, h: 1024, desc: 'Reklamsız (remove_ads)' },
  { file: 'review_store_1290x2796.png', w: 1290, h: 2796, desc: 'Review yardımcı görsel' },
];

function colorModeLabel(info) {
  if (info.colorType === 2) return 'RGB (alpha yok)';
  if (info.colorType === 6) return 'RGBA (alpha var)';
  if (info.colorType === 0) return 'Grayscale';
  if (info.colorType === 4) return 'Grayscale+Alpha';
  if (info.colorType === 3) return 'Indexed';
  return `colorType=${info.colorType}`;
}

function printVerificationTable() {
  console.log('\nDoğrulama (dosyalardan yeniden okundu):');
  const cols = [
    { key: 'file', title: 'Dosya', width: 30 },
    { key: 'size', title: 'Gerçek boyut', width: 14 },
    { key: 'mode', title: 'Renk modu', width: 18 },
    { key: 'alpha', title: 'Şeffaflık', width: 11 },
    { key: 'expected', title: 'Beklenen', width: 13 },
    { key: 'kb', title: 'KB', width: 7 },
    { key: 'status', title: 'Durum', width: 8 },
  ];
  const line = (l, m, r) => l + cols.map((col) => '-'.repeat(col.width + 2)).join(m) + r;
  console.log(line('+', '+', '+'));
  console.log('| ' + cols.map((col) => col.title.padEnd(col.width)).join(' | ') + ' |');
  console.log(line('+', '+', '+'));

  let allOk = true;
  for (const exp of EXPECTED) {
    const file = path.join(OUT_DIR, exp.file);
    let info;
    try {
      info = inspectPng(file);
    } catch (err) {
      allOk = false;
      console.log(`| ${exp.file.padEnd(30)} | OKUNAMADI: ${err.message}`);
      continue;
    }
    const transparent = info.colorType === 4 || info.colorType === 6 || info.hasTRNS;
    const sizeOk = info.width === exp.w && info.height === exp.h;
    const modeOk = info.colorType === 2 && info.bitDepth === 8 && !info.hasTRNS && info.interlace === 0;
    const ok = sizeOk && modeOk;
    if (!ok) allOk = false;
    const row = [
      exp.file.padEnd(30),
      `${info.width}x${info.height}`.padEnd(14),
      colorModeLabel(info).padEnd(18),
      (transparent ? 'VAR' : 'yok').padEnd(11),
      `${exp.w}x${exp.h}`.padEnd(13),
      String(Math.round(info.size / 1024)).padEnd(7),
      (ok ? 'GEÇTİ' : 'HATA').padEnd(8),
    ];
    console.log('| ' + row.join(' | ') + ' |');
  }
  console.log(line('+', '+', '+'));

  const gold500 = fs.existsSync(OUT_DIR)
    ? fs.readdirSync(OUT_DIR).filter((f) => /gold.?500/i.test(f))
    : [];
  console.log(
    gold500.length
      ? `UYARI: gold500 için beklenmeyen dosya(lar) var: ${gold500.join(', ')}`
      : 'Kontrol: gold500 / Altin 500 için dosya üretilmedi (beklendiği gibi).'
  );
  if (!allOk) {
    console.error('HATA: doğrulama başarısız!');
    process.exitCode = 1;
  } else {
    console.log(`Tüm çıktılar doğrulandı → ${path.relative(ROOT, OUT_DIR)}`);
  }
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const packs = [
    { file: 'iap_gold_250_1024.png', coins: 250 },
    { file: 'iap_gold_600_1024.png', coins: 600 },
    { file: 'iap_gold_1000_1024.png', coins: 1000 },
  ];

  for (const pack of packs) {
    const c = drawGoldPack(pack.coins);
    writeRgbPng(path.join(OUT_DIR, pack.file), SIZE, SIZE, c.rgb);
    console.log(`yazıldı: ${pack.file}`);
  }

  const noAds = drawNoAds();
  writeRgbPng(path.join(OUT_DIR, 'iap_noads_1024.png'), SIZE, SIZE, noAds.rgb);
  console.log('yazıldı: iap_noads_1024.png');

  const existing = findStoreImage();
  const review = drawReviewStore(existing);
  writeRgbPng(path.join(OUT_DIR, 'review_store_1290x2796.png'), review.w, review.h, review.rgb);
  console.log('yazıldı: review_store_1290x2796.png');

  printVerificationTable();
}

main();


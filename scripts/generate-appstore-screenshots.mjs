#!/usr/bin/env node
// Renk Sıralama — App Store 1.1.0 ekran görüntüsü seti (4 adet, 1290x2796, RGB PNG).
//
// scripts/appstore-screenshots.html içindeki canvas sahnelerini başsız Chrome ile render eder,
// ardından RGBA ekran görüntüsünü alfasız RGB PNG'ye (colorType 2) dönüştürüp
// assets/appstore-screenshots/ altına kaydeder ve boyut/renk modunu doğrular.
//
// Çıktılar:
//   01_cover.png           — Kapak
//   02_gameplay.png        — Oynanış
//   03_store.png           — Mağaza & IAP (+250/+600/+1000, Reklamları Kaldır 99,99 TL)
//   04_themes_map.png      — Temalar / Bölüm Haritası
//
// Kullanım: node scripts/generate-appstore-screenshots.mjs

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'assets', 'appstore-screenshots');
const HTML = path.join(__dirname, 'appstore-screenshots.html');

const W = 1290;
const H = 2796;

const SCREENS = [
  { id: 1, file: '01_cover.png', desc: 'Kapak' },
  { id: 2, file: '02_gameplay.png', desc: 'Oynanış' },
  { id: 3, file: '03_store.png', desc: 'Mağaza & IAP' },
  { id: 4, file: '04_themes_map.png', desc: 'Temalar / Bölüm Haritası' },
];

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Chrome/Edge bulunamadı. CHROME_PATH ortam değişkenini ayarlayın.');
}

// --- PNG okuma (8-bit RGB/RGBA, filtre 0-4) ---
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
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const ft = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const rv = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      const val =
        ft === 0
          ? rv
          : ft === 1
            ? a + rv
            : ft === 2
              ? b + rv
              : ft === 3
                ? (a + b) >> 1
                : paeth(a, b, c) + rv;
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

function writeRgbPng(file, width, height, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB, alfa yok
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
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

function inspectPng(file) {
  const buf = fs.readFileSync(file);
  let off = 8;
  let info = null;
  let hasTRNS = false;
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
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (!info) throw new Error(`${path.basename(file)}: IHDR yok`);
  return { ...info, hasTRNS };
}

// Başsız Chrome'dan canvas PNG'sini --dump-dom ile alır (compositor ekran görüntüsü GPU karo
// bozulmalarına yol açabildiği için canvas.toDataURL çıktısı DOM üzerinden okunur).
function captureScreen(chrome, url, shot, profile) {
  return new Promise((resolve, reject) => {
    const args = [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      `--user-data-dir=${profile}`,
      '--virtual-time-budget=3000',
      '--dump-dom',
      url,
    ];
    const child = spawn(chrome, args, { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    const chunks = [];
    let size = 0;
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {}
      reject(new Error('Chrome --dump-dom zaman aşımı'));
    }, 90000);
    child.stdout.on('data', (d) => {
      chunks.push(d);
      size += d.length;
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('close', () => {
      clearTimeout(timer);
      try {
        const html = Buffer.concat(chunks, size).toString('utf8');
        const m = html.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/);
        if (!m) throw new Error('canvas PNG verisi DOM çıktısında bulunamadı');
        fs.writeFileSync(shot, Buffer.from(m[1], 'base64'));
        resolve();
      } catch (err) {
        reject(err);
      }
    });
  });
}

async function main() {
  if (!fs.existsSync(HTML)) throw new Error(`HTML bulunamadı: ${HTML}`);
  const chrome = findChrome();
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'colorsort-shots-'));
  const profileDir = path.join(tmpDir, 'profile');
  const htmlUrl = pathToFileURL(HTML).href;

  console.log(`Tarayıcı: ${chrome}`);
  try {
    for (const s of SCREENS) {
      const shot = path.join(tmpDir, `${s.id}.png`);
      const url = `${htmlUrl}?screen=${s.id}`;
      await captureScreen(chrome, url, shot, path.join(profileDir, String(s.id)));
      if (!fs.existsSync(shot)) throw new Error(`${s.file}: ekran görüntüsü oluşmadı`);
      const png = readPng(shot);
      if (png.width !== W || png.height !== H) {
        throw new Error(`${s.file}: beklenen ${W}x${H}, gelen ${png.width}x${png.height}`);
      }
      // RGBA → RGB (zemine bindir; tuval zaten opak)
      const rgb = Buffer.alloc(W * H * 3);
      for (let i = 0, j = 0; i < png.rgba.length; i += 4, j += 3) {
        rgb[j] = png.rgba[i];
        rgb[j + 1] = png.rgba[i + 1];
        rgb[j + 2] = png.rgba[i + 2];
      }
      writeRgbPng(path.join(OUT_DIR, s.file), W, H, rgb);
      console.log(`yazıldı: ${s.file} (${s.desc})`);
    }
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3 });
    } catch {}
  }

  // Doğrulama tablosu
  console.log('\nDoğrulama (dosyalardan yeniden okundu):');
  const cols = [
    ['Dosya', 24],
    ['Boyut', 12],
    ['Renk modu', 18],
    ['Şeffaflık', 11],
    ['KB', 7],
    ['Durum', 8],
  ];
  const sep = '+' + cols.map(([, w]) => '-'.repeat(w + 2)).join('+') + '+';
  console.log(sep);
  console.log('| ' + cols.map(([t, w]) => t.padEnd(w)).join(' | ') + ' |');
  console.log(sep);
  let ok = true;
  for (const s of SCREENS) {
    const info = inspectPng(path.join(OUT_DIR, s.file));
    const transparent = info.colorType === 4 || info.colorType === 6 || info.hasTRNS;
    const pass =
      info.width === W &&
      info.height === H &&
      info.colorType === 2 &&
      info.bitDepth === 8 &&
      !info.hasTRNS &&
      info.interlace === 0;
    if (!pass) ok = false;
    console.log(
      '| ' +
        [
          s.file.padEnd(24),
          `${info.width}x${info.height}`.padEnd(12),
          (info.colorType === 2 ? 'RGB (alpha yok)' : `colorType=${info.colorType}`).padEnd(18),
          (transparent ? 'VAR' : 'yok').padEnd(11),
          String(Math.round(info.size / 1024)).padEnd(7),
          (pass ? 'GEÇTİ' : 'HATA').padEnd(8),
        ].join(' | ') +
        ' |'
    );
  }
  console.log(sep);
  if (!ok) {
    console.error('HATA: doğrulama başarısız');
    process.exitCode = 1;
  } else {
    console.log(`Tüm görseller doğrulandı → ${path.relative(ROOT, OUT_DIR)}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

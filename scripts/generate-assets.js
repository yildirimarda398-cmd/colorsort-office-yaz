// Renk Sıralama — ikon varlıklarını normalize eder (harici bağımlılık yok, saf Node):
//   assets/images/icon.png    → 1024x1024, alfasız RGB (App Store ikon kuralları; 5MB+ dosya küçülür)
//   assets/images/favicon.png → 64x64, alfasız RGB, uygulama ikonundan küçültülmüş (web favicon)
// Kullanım: `node scripts/generate-assets.js`
// Girdi: mevcut assets/images/icon.png (8-bit RGB/RGBA PNG, filtre 0-4 desteklenir).

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ASSETS = path.join(__dirname, '..', 'assets', 'images');
const ICON_PATH = path.join(ASSETS, 'icon.png');
const FAVICON_PATH = path.join(ASSETS, 'favicon.png');

const ICON_SIZE = 1024;
const FAVICON_SIZE = 64;
// Olası saydam pikseller için arka plan (Gece teması köşe rengi).
const BG = [11, 16, 32];

function readPng(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error(`${file}: PNG değil`);
  let off = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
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
    } else if (type === 'IDAT') {
      idat.push(data);
    }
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
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const ft = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const rv = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      const val = ft === 0 ? rv : ft === 1 ? a + rv : ft === 2 ? b + rv : ft === 3 ? (a + b) >> 1 : paeth(a, b, c) + rv;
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
    const tmp = prev; prev = cur; cur = tmp;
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

/** Alfasız (colorType 2 / RGB) PNG yazar; saydam pikseller BG üzerine bindirilir. */
function writeRgbPng(file, width, height, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB (alfa yok)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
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

/** Kutulu (box) ölçekleme: kaynak kareyi hedef boyuta tam böler, alfa BG üzerine bindirilir. */
function downsampleRgb(src, size) {
  const { width, height, rgba } = src;
  if (width % size !== 0 || height % size !== 0) {
    throw new Error(`Kaynak ${width}x${height}, hedef ${size} ile tam bölünmüyor`);
  }
  const fx = width / size;
  const fy = height / size;
  const out = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let sy = y * fy; sy < (y + 1) * fy; sy++) {
        for (let sx = x * fx; sx < (x + 1) * fx; sx++) {
          const i = (sy * width + sx) * 4;
          const a = rgba[i + 3] / 255;
          r += rgba[i] * a + BG[0] * (1 - a);
          g += rgba[i + 1] * a + BG[1] * (1 - a);
          b += rgba[i + 2] * a + BG[2] * (1 - a);
          n++;
        }
      }
      const o = (y * size + x) * 3;
      out[o] = Math.round(r / n);
      out[o + 1] = Math.round(g / n);
      out[o + 2] = Math.round(b / n);
    }
  }
  return out;
}

function main() {
  const src = readPng(ICON_PATH);
  if (src.width !== src.height) throw new Error('İkon kare olmalı');
  // 2048 → 1024 ve 2048 → 64 tam bölünür (1024 ve 32 katları).
  const iconRgb = downsampleRgb(src, ICON_SIZE);
  writeRgbPng(ICON_PATH, ICON_SIZE, ICON_SIZE, iconRgb);
  // Favicon'u yeni 1024'lük ikondan değil, tam çözünürlüklü kaynaktan üret.
  const favRgb = downsampleRgb(src, FAVICON_SIZE);
  writeRgbPng(FAVICON_PATH, FAVICON_SIZE, FAVICON_SIZE, favRgb);
  console.log(
    `icon.png: ${ICON_SIZE}x${ICON_SIZE} RGB (${fs.statSync(ICON_PATH).size} bayt)\n` +
      `favicon.png: ${FAVICON_SIZE}x${FAVICON_SIZE} RGB (${fs.statSync(FAVICON_PATH).size} bayt)`
  );
}

main();

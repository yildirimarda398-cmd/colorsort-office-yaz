#!/usr/bin/env node
// data/targets_300.csv doğrulayıcı (dry-run, harici bağımlılık yok).
// Kontroller: başlık sırası, satır sayısı/ID tekilliği, platform & segment & durum değerleri,
// handle/e-posta biçimi, ISO tarih biçimi.
// Kullanım: node scripts/validate-targets.mjs [--file data/targets_300.csv]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const fileArg = args.indexOf('--file');
const FILE = path.resolve(ROOT, fileArg >= 0 ? args[fileArg + 1] : 'data/targets_300.csv');

const HEADERS = ['id', 'handle_or_email', 'platform', 'segment', 'status', 'last_contact_at'];
const PLATFORMS = new Set(['instagram', 'tiktok', 'email', 'youtube', 'x', 'threads']);
const SEGMENTS = new Set([
  'testflight_cinar',
  'testflight_team',
  'testflight_nokta',
  'micro_influencer',
  'puzzle_community',
  'existing_player',
  'other',
]);
const STATUSES = new Set(['queued', 'contacted', 'replied', 'skip', 'bounced']);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HANDLE_RE = /^@[A-Za-z0-9._]{2,30}$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

if (!fs.existsSync(FILE)) {
  console.error(`HATA: dosya bulunamadı: ${path.relative(ROOT, FILE)}`);
  process.exit(1);
}

const lines = fs
  .readFileSync(FILE, 'utf8')
  .split(/\r?\n/)
  .filter((l) => l.trim().length > 0);

const errors = [];
const warnings = [];

const header = lines[0].split(',').map((h) => h.trim());
if (header.join(',') !== HEADERS.join(',')) {
  errors.push(`Başlık uyuşmuyor. Beklenen: ${HEADERS.join(',')} | Bulunan: ${header.join(',')}`);
}

const seenIds = new Set();
const seenContacts = new Set();
const byStatus = {};
const byPlatform = {};
const bySegment = {};
let rowCount = 0;

for (let i = 1; i < lines.length; i++) {
  const lineNo = i + 1;
  const cols = lines[i].split(',').map((c) => c.trim());
  if (cols.length !== HEADERS.length) {
    errors.push(`Satır ${lineNo}: ${cols.length} sütun (beklenen ${HEADERS.length})`);
    continue;
  }
  const [id, contact, platform, segment, status, lastContact] = cols;
  rowCount++;

  if (!/^T\d{3,}$/.test(id)) warnings.push(`Satır ${lineNo}: id biçimi beklenmedik (${id})`);
  if (seenIds.has(id)) errors.push(`Satır ${lineNo}: tekrar eden id ${id}`);
  seenIds.add(id);

  if (!PLATFORMS.has(platform)) errors.push(`Satır ${lineNo}: geçersiz platform "${platform}"`);
  if (!SEGMENTS.has(segment)) errors.push(`Satır ${lineNo}: geçersiz segment "${segment}"`);
  if (!STATUSES.has(status)) errors.push(`Satır ${lineNo}: geçersiz durum "${status}"`);

  if (platform === 'email') {
    if (!EMAIL_RE.test(contact)) errors.push(`Satır ${lineNo}: geçersiz e-posta "${contact}"`);
  } else if (!HANDLE_RE.test(contact)) {
    errors.push(`Satır ${lineNo}: geçersiz handle "${contact}"`);
  }
  const contactKey = `${platform}:${contact.toLowerCase()}`;
  if (seenContacts.has(contactKey)) warnings.push(`Satır ${lineNo}: tekrar eden iletişim ${contact}`);
  seenContacts.add(contactKey);

  if (status === 'contacted' || status === 'replied') {
    if (!ISO_RE.test(lastContact)) errors.push(`Satır ${lineNo}: last_contact_at ISO değil ("${lastContact}")`);
  } else if (lastContact && !ISO_RE.test(lastContact)) {
    errors.push(`Satır ${lineNo}: last_contact_at ISO değil ("${lastContact}")`);
  }

  byStatus[status] = (byStatus[status] || 0) + 1;
  byPlatform[platform] = (byPlatform[platform] || 0) + 1;
  bySegment[segment] = (bySegment[segment] || 0) + 1;
}

console.log(`Dosya: ${path.relative(ROOT, FILE)}`);
console.log(`Toplam satır: ${rowCount}`);
console.log('Duruma göre:', JSON.stringify(byStatus));
console.log('Platforma göre:', JSON.stringify(byPlatform));
console.log('Segmente göre:', JSON.stringify(bySegment));
if (warnings.length) {
  console.log(`\nUyarılar (${warnings.length}):`);
  for (const w of warnings.slice(0, 20)) console.log('  - ' + w);
}
if (errors.length) {
  console.error(`\nHATALAR (${errors.length}):`);
  for (const e of errors.slice(0, 50)) console.error('  - ' + e);
  console.error('Doğrulama BAŞARISIZ.');
  process.exit(1);
}
console.log('\nDoğrulama GEÇTİ (dry-run — hiçbir dosya değiştirilmedi).');

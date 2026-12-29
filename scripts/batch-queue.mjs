#!/usr/bin/env node
// Günlük outreach batch kuyruğu — VARSAYILAN DRY-RUN, onay kapılı.
// Gerçek dış gönderim (DM/e-posta/API) bu scriptte YOKTUR; yalnızca plan/log/CSV günceller.
//
// Kullanım:
//   node scripts/batch-queue.mjs                      → dry-run plan (limit: 25)
//   node scripts/batch-queue.mjs --limit 10           → dry-run plan (limit: 10)
//   node scripts/batch-queue.mjs --apply --confirm-approval [--limit N]
//        → onaylı batch'i logs/outreach.jsonl'a "dry_run": false plan kaydı olarak yazar
//          ve targets_300.csv durumunu contacted yapar (yine de dış gönderim yapılmaz).
//
// Ayarlar: günlük limit varsayılan 25 (max 50). Aynı hedefe 7 gün içinde tekrar yazılmaz.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TARGETS = path.join(ROOT, 'data', 'targets_300.csv');
const OUTREACH_LOG = path.join(ROOT, 'logs', 'outreach.jsonl');
const DAILY_LIMIT_DEFAULT = 25;
const DAILY_LIMIT_MAX = 50;
const FOLLOWUP_COOLDOWN_DAYS = 7;
const HEADERS = ['id', 'handle_or_email', 'platform', 'segment', 'status', 'last_contact_at'];

const argv = process.argv.slice(2);
const hasFlag = (f) => argv.includes(f);
const flagValue = (f) => {
  const i = argv.indexOf(f);
  return i >= 0 ? argv[i + 1] : undefined;
};

const apply = hasFlag('--apply');
const confirmed = hasFlag('--confirm-approval');
const limitRaw = Number(flagValue('--limit') ?? DAILY_LIMIT_DEFAULT);
const limit = Number.isFinite(limitRaw)
  ? Math.max(1, Math.min(DAILY_LIMIT_MAX, Math.floor(limitRaw)))
  : DAILY_LIMIT_DEFAULT;

if (apply && !confirmed) {
  console.error('RED: --apply için --confirm-approval bayrağı zorunlu (onay kapısı). Hiçbir şey değiştirilmedi.');
  process.exit(2);
}

if (!fs.existsSync(TARGETS)) {
  console.error('HATA: data/targets_300.csv bulunamadı. Önce validate-targets.mjs çalıştırın.');
  process.exit(1);
}

const lines = fs.readFileSync(TARGETS, 'utf8').split(/\r?\n/).filter((l) => l.trim());
const header = lines[0].split(',').map((h) => h.trim());
if (header.join(',') !== HEADERS.join(',')) {
  console.error('HATA: targets CSV başlığı beklenenle uyuşmuyor.');
  process.exit(1);
}

const now = new Date();
const today = now.toISOString().slice(0, 10);

// Bugün zaten planlanan/gönderilen batch sayısı (log üzerinden günlük kota)
let sentToday = 0;
if (fs.existsSync(OUTREACH_LOG)) {
  const logs = fs
    .readFileSync(OUTREACH_LOG, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  sentToday = logs.filter((r) => r.action === 'batch_planned' && String(r.ts || '').startsWith(today)).length;
}

const remainingToday = Math.max(0, limit - sentToday);
const rows = [];
const picked = [];
const skipped = { notQueued: 0, cooldown: 0 };

const cooldownMs = FOLLOWUP_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

for (let i = 1; i < lines.length; i++) {
  const cols = lines[i].split(',').map((c) => c.trim());
  const [id, contact, platform, segment, status, lastContact] = cols;
  rows.push(cols);
  if (status !== 'queued') {
    skipped.notQueued++;
    continue;
  }
  if (lastContact) {
    const t = Date.parse(lastContact);
    if (Number.isFinite(t) && now.getTime() - t < cooldownMs) {
      skipped.cooldown++;
      continue;
    }
  }
  if (picked.length < remainingToday) picked.push({ id, contact, platform, segment, lastContact });
}

console.log('=== Renk Sıralama — Outreach Batch Kuyruğu ===');
console.log(`Tarih: ${today} · Mod: ${apply ? 'APPLY (onaylı plan kaydı)' : 'DRY-RUN (varsayılan)'}`);
console.log(`Günlük limit: ${limit} · Bugün planlanan: ${sentToday} · Kalan kota: ${remainingToday}`);
console.log(`Toplam hedef: ${rows.length} · queued dışı atlandı: ${skipped.notQueued} · cooldown atlandı: ${skipped.cooldown}`);
console.log(`Seçilen hedef: ${picked.length}`);
for (const p of picked) {
  console.log(`  - ${p.id} | ${p.platform.padEnd(9)} | ${p.segment.padEnd(17)} | ${p.contact}`);
}
console.log('\nGerçek dış gönderim: KAPALI (DM/e-posta/API çağrısı yapılmaz).');

if (!apply) {
  console.log('\nDRY-RUN tamamlandı — hiçbir dosya/log değiştirilmedi. Uygulamak için: --apply --confirm-approval');
  process.exit(0);
}

if (!picked.length) {
  console.log('Onaylı mod: seçilecek hedef yok, değişiklik yazılmadı.');
  process.exit(0);
}

// 1) Log kaydı (bir batch_planned kaydı)
const ts = now.toISOString();
const logEntry = {
  ts,
  agent: 'queue-runner',
  action: 'batch_planned',
  mode: 'approved-plan',
  dry_run: false,
  external_send: false,
  batch_size: picked.length,
  limit,
  target_ids: picked.map((p) => p.id),
  note: 'İnsan onaylı plan kaydı; dış gönderim kapalı, yalnızca kuyruk durumu işaretlendi.',
};
fs.mkdirSync(path.dirname(OUTREACH_LOG), { recursive: true });
fs.appendFileSync(OUTREACH_LOG, JSON.stringify(logEntry) + '\n');

// 2) CSV durum güncellemesi
const pickedIds = new Set(picked.map((p) => p.id));
const out = [HEADERS.join(',')];
for (const cols of rows) {
  const [id, contact, platform, segment, status, lastContact] = cols;
  if (pickedIds.has(id) && status === 'queued') {
    out.push([id, contact, platform, segment, 'contacted', ts].join(','));
    pickedIds.delete(id);
  } else {
    out.push(cols.join(','));
  }
}
fs.writeFileSync(TARGETS, out.join('\n') + '\n');

console.log(`\nAPPLY tamamlandı: ${picked.length} hedef 'contacted' işaretlendi, logs/outreach.jsonl'a 1 kayıt eklendi (dış gönderim yapılmadı).`);

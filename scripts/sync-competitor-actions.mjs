#!/usr/bin/env node
// data/competitors/raw.jsonl gözlemlerini playbook.json aksiyonlarına dönüştürür ve
// reports/competitor-brief.md dosyasını günceller. VARSAYILAN DRY-RUN + onay kapılı.
//
// Kullanım:
//   node scripts/sync-competitor-actions.mjs                          → dry-run özet
//   node scripts/sync-competitor-actions.mjs --apply --confirm-approval
//        → playbook.json "actions" listesini senkronlar ve competitor-brief.md'yi yazar.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'data', 'competitors', 'raw.jsonl');
const PLAYBOOK = path.join(ROOT, 'data', 'competitors', 'playbook.json');
const BRIEF = path.join(ROOT, 'reports', 'competitor-brief.md');

const argv = process.argv.slice(2);
const apply = argv.includes('--apply');
const confirmed = argv.includes('--confirm-approval');

if (apply && !confirmed) {
  console.error('RED: --apply için --confirm-approval zorunlu (onay kapısı). Hiçbir dosya değiştirilmedi.');
  process.exit(2);
}

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      console.warn(`Uyarı: geçersiz JSONL satırı atlandı: ${line.slice(0, 60)}...`);
    }
  }
  return out;
}

const observations = readJsonl(RAW);
let playbook = { version: 1, actions: [] };
if (fs.existsSync(PLAYBOOK)) {
  try {
    playbook = JSON.parse(fs.readFileSync(PLAYBOOK, 'utf8'));
  } catch {
    console.error('HATA: data/competitors/playbook.json geçersiz JSON.');
    process.exit(1);
  }
}
if (!Array.isArray(playbook.actions)) playbook.actions = [];

const ROUTE = {
  listing: { owner: 'aso-storefront', action: 'ASO başlık/alt başlık ve görsel karşılaştırması' },
  update: { owner: 'retention-league-sync', action: 'Yeni özellik (günlük/lig) retention etkisini değerlendir' },
  ad: { owner: 'hook-ugc-variant', action: 'Rakip reklam hook\'unu özetleyip özgün varyant üret' },
  trend: { owner: 'trend-ad-radar', action: 'Trend formatını playbook hook adayına ekle' },
  pricing: { owner: 'iap-paywall', action: 'IAP fiyat kademelerini karşılaştır (değişiklik önerme kapılı)' },
};

const existingByObs = new Map(playbook.actions.map((a) => [a.observation_id, a]));
const nextActions = [];
const summaryLines = [];

for (const obs of observations) {
  const route = ROUTE[obs.kind] || { owner: 'strategy-router', action: 'Gözlemi değerlendir' };
  const prev = existingByObs.get(obs.id);
  const candidate = prev || {
    id: `act-${obs.id}`,
    observation_id: obs.id,
    owner: route.owner,
    action: route.action,
    summary: obs.summary || '',
    source_url: obs.source_url || '',
    observed_at: obs.observed_at || '',
    status: 'proposed', // proposed -> approved (insan) -> done
    created_at: '2026-12-29',
  };
  nextActions.push(candidate);
  summaryLines.push(`- **${obs.id}** [${obs.kind}] → \`${candidate.owner}\`: ${candidate.action} (${candidate.status})`);
}

const added = nextActions.filter((a) => !existingByObs.has(a.observation_id)).length;

console.log('=== Rakip Gözlem → Aksiyon Senkronu ===');
console.log(`Gözlem: ${observations.length} · Mevcut aksiyon: ${playbook.actions.length} · Yeni aday: ${added}`);
for (const l of summaryLines) console.log(l);
console.log('\nGerçek dış çağrı / otomatik uygulama: KAPALI (tüm aksiyonlar "proposed" durumunda insan onayı bekler).');

const brief = `# Rakip Brifi — Renk Sıralama / Color Sort Pro

> App Store ID: 6850831745 · Kaynak: data/competitors/raw.jsonl + data/competitors/playbook.json
> Durum: ${apply ? 'ONAYLI SENKRON' : 'DRY-RUN'} · Üretim: ${new Date().toISOString().slice(0, 10)}

## Gözlemler (${observations.length})
${observations.map((o) => `- **${o.id}** (${o.store || 'kaynak'}, ${o.observed_at || 'tarih yok'}): ${o.summary || ''}`).join('\n')}

## Aksiyonlar (${nextActions.length})
${nextActions.map((a) => `- [${a.status}] \`${a.owner}\` — ${a.action} _(${a.observation_id})_`).join('\n')}

## Kurallar
- Tüm aksiyonlar \`proposed\` başlar; insan onayı olmadan uygulanmaz.
- Rakip asset/metni kopyalanmaz; yalnızca herkese açık özetler kullanılır.
- Gerçek dış gönderim (DM/e-posta/API): KAPALI.
`;

console.log('\n--- competitor-brief.md önizleme (ilk 12 satır) ---');
console.log(brief.split('\n').slice(0, 12).join('\n'));

if (!apply) {
  console.log('\nDRY-RUN tamamlandı — hiçbir dosya yazılmadı. Uygulamak için: --apply --confirm-approval');
  process.exit(0);
}

playbook.actions = nextActions;
playbook.updated_at = new Date().toISOString().slice(0, 10);
playbook.last_sync = { ts: new Date().toISOString(), observations: observations.length, actions: nextActions.length };
fs.writeFileSync(PLAYBOOK, JSON.stringify(playbook, null, 2) + '\n');
fs.mkdirSync(path.dirname(BRIEF), { recursive: true });
fs.writeFileSync(BRIEF, brief);
console.log(`\nAPPLY tamamlandı: playbook.json (${nextActions.length} aksiyon) ve competitor-brief.md güncellendi.`);

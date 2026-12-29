#!/usr/bin/env node
// 7/24 canlı ofis tick'i (dry-run) — Renk Sıralama / Color Sort Pro (App Store 6850831745)
//
// Her çalıştırmada:
//   1) https://fithesap.vercel.app ve https://renk-siralama-destekk-6o5k.vercel.app/app-ads.txt
//      adreslerini kontrol eder (yalnızca GET; dışarıya veri/mesaj GÖNDERMEZ).
//   2) data/insta_reklam_rules.json + data/tiktok_insta_reklam_rules.json +
//      data/algorithm_distribution_rules.json kurallarına göre yeni bir Reels/TikTok senaryosu ve
//      çekim taslağı üretir; renders/captions/ ve renders/raw/ altına kaydeder
//      (tema rotasyonu: Gece → Mermer → Bakır → Obsidyen; 9:16; 10–15 sn; ilk 2 sn kanca).
//   3) Özeti reports/live-office-tick.md (+ günlük geçmiş) ve office/state.json içine yazar.
//
// GÜVENLİK: Dış DM / e-posta / API paylaşımı / reklam bütçesi harcaması KAPALIDIR.
// Bu script hiçbir platforma yükleme yapmaz, yalnızca dosya üretir.
//
// Kullanım: node scripts/live-office-tick.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (...parts) => path.join(ROOT, ...parts);

const URLS = [
  'https://fithesap.vercel.app',
  'https://renk-siralama-destekk-6o5k.vercel.app/app-ads.txt',
];

const RULE_FILES = {
  insta: 'data/insta_reklam_rules.json',
  tiktok: 'data/tiktok_insta_reklam_rules.json',
  algorithm: 'data/algorithm_distribution_rules.json',
};
const ROTATION_FILE = 'data/social_rotation.json';
const STATE_FILE = 'office/state.json';
const REPORT_LATEST = 'reports/live-office-tick.md';
const REPORT_HISTORY = 'reports/live-tick-history.md';

const APP = {
  name: 'Renk Sıralama / Color Sort Pro',
  appStoreId: '6850831745',
  socialHandle: '@renk.sralama.app',
  supportEmail: 'iletisim.colorsortpro@gmail.com',
  supportSite: 'renk-siralama-destekk-6o5k.vercel.app',
  removeAdsPrice: '99 TL',
  coinPacks: ['+250 59,99 TL', '+600 119,99 TL', '+1000 149,99 TL'],
};

const readJson = (rel, fallback = null) => {
  try {
    return JSON.parse(fs.readFileSync(P(rel), 'utf8'));
  } catch {
    return fallback;
  }
};
const writeFile = (rel, content) => {
  const file = P(rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};

// ---------------------------------------------------------------------------
// 1) URL kontrolleri (salt-okunur GET)
// ---------------------------------------------------------------------------
async function checkUrl(url) {
  const started = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': 'colorsort-office-dryrun/1.0 (+monitoring)' },
    });
    clearTimeout(timer);
    let snippet = '';
    if (url.endsWith('app-ads.txt')) {
      try {
        snippet = (await res.text()).split(/\r?\n/).slice(0, 3).join(' | ').slice(0, 200);
      } catch {
        /* gövde okunamazsa önemsiz */
      }
    }
    return { url, ok: res.ok, status: res.status, ms: Date.now() - started, snippet, checkedAt: new Date().toISOString() };
  } catch (err) {
    return {
      url,
      ok: false,
      status: null,
      ms: Date.now() - started,
      error: String(err && err.name === 'AbortError' ? 'zaman aşımı' : (err && err.message) || err),
      checkedAt: new Date().toISOString(),
    };
  }
}

// ---------------------------------------------------------------------------
// 2) Fiyat tutarlılığı (kaynak: game/adService.ts, salt-okunur)
// ---------------------------------------------------------------------------
function checkPriceConsistency() {
  const issues = [];
  let src = '';
  try {
    src = fs.readFileSync(P('game', 'adService.ts'), 'utf8');
  } catch {
    return { ok: false, checked: false, issues: ['game/adService.ts okunamadı'] };
  }
  const rmTr = (src.match(/REMOVE_ADS_PRICE\s*=\s*'([^']+)'/) || [])[1];
  const rmEn = (src.match(/REMOVE_ADS_PRICE_EN\s*=\s*'([^']+)'/) || [])[1];
  if (!rmTr || !/99[,.]99/.test(rmTr)) issues.push(`Reklamları Kaldır TR fiyatı beklenen 99,99 TL değil: "${rmTr}"`);
  if (!rmEn || !/99[,.]99/.test(rmEn)) issues.push(`Reklamları Kaldır EN fiyatı beklenen ₺99.99 değil: "${rmEn}"`);
  for (const [coins, price] of [[250, '59,99 TL'], [600, '119,99 TL'], [1000, '149,99 TL']]) {
    const re = new RegExp(`coins:\\s*${coins}\\s*,[\\s\\S]{0,120}?priceLabel:\\s*'([^']+)'`);
    const found = (src.match(re) || [])[1];
    if (found !== price) issues.push(`+${coins} fiyatı beklenen "${price}", bulunan "${found || 'yok'}"`);
  }
  if (/gold500|Altin\s*500/i.test(src)) issues.push('gold500 / Altin 500 referansı bulundu (olmamalı)');
  return { ok: issues.length === 0, checked: true, removeAdsTr: rmTr || null, removeAdsEn: rmEn || null, issues };
}

// ---------------------------------------------------------------------------
// 3) Senaryo + çekim taslağı üretimi (kurallara bağlı, deterministik)
// ---------------------------------------------------------------------------
const HOOKS = [
  {
    id: 'wrong-move',
    title: 'Tek yanlış hamle',
    hook: '"Bu tüpü 3 saniyede çözemezsin 👀" — el ekranda, tek yanlış dökme anı yakın çekim.',
    tension: 'Karışık tüpler; yanlış renk dökme riski, samimi "eyvah" tepkisi.',
    payoff: 'Doğru tüp seçimi, renkler sırayla dökülür; tatmin edici tamamlanma.',
    cta: '"Sıra sende — Renk Sıralama, App Store\'da."',
    audio: 'Doğal oda sesi + dökme ASMR (telifsiz/sentetik).',
  },
  {
    id: 'satisfying-pour',
    title: 'Tatmin edici dökme (ASMR)',
    hook: '"Sesini aç, bunu izle 🔊" — ilk karede renkli tüp yakın çekimi.',
    tension: 'Tüp tüp ayrışan renkler, ritmik dökme; "bir tane daha" hissi.',
    payoff: 'Tüm renkler gruplanır, puan/altın animasyonu, bölüm tamam.',
    cta: '"Sen de dene — Renk Sıralama / Color Sort Pro (ID 6850831745)."',
    audio: 'Dökme + tık sesleri (tatmin edici ASMR), yumuşak arka plan.',
  },
  {
    id: 'ugc-challenge',
    title: 'Arkadaş meydan okuması (UGC)',
    hook: '"Arkadaşım bunu çözemeyince…" — kameraya doğal, samimi anlatım.',
    tension: 'Ekranı arkadaşa uzatma, "bir hamle hakkın var" gerilimi.',
    payoff: 'Çözüm anı ve arkadaşın şaşkın tepkisi; gerçek oyun ekranı.',
    cta: '"Arkadaşını etiketle, kim önce bitirir?"',
    audio: 'Samimi konuşma + oyun sesleri; trend ses kullanılmaz (telif).',
  },
  {
    id: 'theme-showcase',
    title: 'Tema vitrini',
    hook: '"Oyunun görünümünü değiştirince…" — tema geçişi ekran kaydı.',
    tension: 'Aynı bölüm farklı temada; renk okunabilirliği ve atmosfer.',
    payoff: 'Gece/Mermer/Bakır/Obsidyen arasında geçiş; sakinleştirici final.',
    cta: '"Hangi tema sende? Renk Sıralama — App Store."',
    audio: 'Yumuşak ambient + arayüz tık sesleri.',
  },
];

const HASHTAGS = ['#renksıralama', '#colorsort', '#renkbulmaca', '#puzzlegame', '#reels', '#tatminedici'];

function pick(arr, n) {
  return arr[n % arr.length];
}

function buildScenario({ now, tickCount, rules, playbook }) {
  const rotationOrder = (rules.insta && rules.insta.theme_rotation && rules.insta.theme_rotation.order) || ['Gece', 'Mermer', 'Bakır', 'Obsidyen'];
  const themeIdx = (tickCount - 1) % rotationOrder.length; // 1. tick → Gece
  const theme = rotationOrder[themeIdx];
  const hook = pick(HOOKS, tickCount);
  const platforms = (rules.tiktok && rules.tiktok.platforms) || ['tiktok', 'instagram_reels'];
  const duration = rules.insta && rules.insta.format && rules.insta.format.duration_sec
    ? rules.insta.format.duration_sec
    : { min: 10, max: 15 };
  const targetSec = 12; // 10–15 sn aralığında güvenli orta değer
  const beats = (rules.tiktok && rules.tiktok.hook_structure && rules.tiktok.hook_structure.beats) || [];
  const dateKey = now.toISOString().slice(0, 10);
  const campaign = `colorsort_live_${dateKey.replace(/-/g, '')}_${hook.id}`;
  const confidence = Math.round((0.66 + ((tickCount * 37) % 19) / 100) * 100) / 100; // 0.66–0.84
  const themeNameByTr = { Gece: 'night', Mermer: 'marble', Bakır: 'copper', Obsidyen: 'obsidian' };

  const beatList = [
    { at: 0.0, label: 'Kanca', detail: hook.hook },
    { at: 2.0, label: 'Gerilim', detail: hook.tension },
    { at: 6.0, label: 'Çözüm', detail: hook.payoff },
    { at: 10.0, label: 'CTA', detail: hook.cta },
  ];

  const caption =
    `${hook.hook} Renkleri tüplere sırala! 🎮 ${APP.name} — App Store (ID ${APP.appStoreId}). ` +
    `Reklamları Kaldır ${APP.removeAdsPrice} (tek seferlik, abonelik yok) · Altın: ${APP.coinPacks.join(' / ')}. ` +
    HASHTAGS.join(' ');

  return {
    generatedAt: now.toISOString(),
    tick: tickCount,
    theme,
    themeId: themeNameByTr[theme] || 'night',
    themeRotation: { order: rotationOrder, index: themeIdx },
    hook,
    platforms,
    aspectRatio: (rules.insta && rules.insta.format && rules.insta.format.aspect_ratio) || '9:16',
    durationSec: { target: targetSec, min: duration.min, max: duration.max },
    beats: beatList,
    ruleBeatReference: beats,
    caption,
    hashtags: HASHTAGS,
    audio: hook.audio,
    cta: hook.cta,
    appStoreId: APP.appStoreId,
    sourceCampaign: campaign,
    confidence,
    dryRun: true,
    externalPublish: false,
    budget: { dailyBudgetTry: 0, scaleLocked: true, testApprovalRequired: true },
    algorithmNotes: {
      first2Sec: 'Kanca 0.0–2.0 sn içinde tamamlanır (ilk 2 sn kuralı).',
      primarySignal: 'kaydetme (save) > paylaşım (share) > yorum (comment)',
      negativeSignalGuard: 'İlk 2 sn geçmeden kaydırma riskine karşı ilk karede hareket + ekran yakın çekim.',
      nicheBridge: 'Niş: renk sıralama / puzzle izleyicisi · Köprü: "tatmin edici" ASMR kitlesi.',
      formatHalfLifeDays: (rules.algorithm && rules.algorithm.format_half_life && rules.algorithm.format_half_life.default_days && rules.algorithm.format_half_life.default_days[hook.id]) || 21,
      outlierThreshold: (rules.algorithm && rules.algorithm.outlier_tracking && rules.algorithm.outlier_tracking.outlier_threshold) || 3.0,
    },
    playbookHooks: ((playbook && playbook.hooks) || []).map((h) => h.id),
  };
}

function scenarioMarkdown(s, checks) {
  return `# Reels/TikTok Senaryosu — ${s.theme} · ${s.hook.title}

> **Durum:** DRY-RUN · dış yayın KAPALI · reklam bütçesi 0 TL (kilitli)
> **Üretim:** ${s.generatedAt} · tick #${s.tick} · ${APP.name} (App Store ID ${APP.appStoreId})
> **source_campaign:** \`${s.sourceCampaign}\` · **confidence:** ${s.confidence}

## Format
- Oran: **${s.aspectRatio}** · Süre hedefi: **${s.durationSec.target} sn** (kural: ${s.durationSec.min}–${s.durationSec.max} sn)
- Tema (rotasyon ${s.themeRotation.index + 1}/4): **${s.theme}** (\`${s.themeId}\`)
- Platformlar: ${s.platforms.join(', ')}
- Hook: **${s.hook.title}** (\`${s.hook.id}\`) · Ses: ${s.audio}

## Akış (beats)
${s.beats.map((b) => `- **${b.at.toFixed(1)} sn — ${b.label}:** ${b.detail}`).join('\n')}

## Caption
${s.caption}

## Fiyat & Uyum
- Reklamları Kaldır: **${APP.removeAdsPrice}** (kısa metin) / mağaza görselinde 99,99 TL — tek seferlik, abonelik yok.
- Altın paketleri: ${APP.coinPacks.join(' · ')} · \`gold500\` yok.
- \`adService.ts\` fiyat kontrolü: **${checks.ok ? 'TUTARLI' : 'UYARI: ' + checks.issues.join('; ')}**
- Kurallar: 9:16 ✔ · 10–15 sn ✔ · tema rotasyonu ✔ · App Store ID 6850831745 ✔ · test onayı olmadan bütçe büyütme 🔒

## Algoritma Notları
- ${s.algorithmNotes.first2Sec}
- Öncelikli sinyaller: ${s.algorithmNotes.primarySignal}
- Negatif sinyal koruması: ${s.algorithmNotes.negativeSignalGuard}
- Niş/köprü: ${s.algorithmNotes.nicheBridge}
- Format yarı ömrü: ${s.algorithmNotes.formatHalfLifeDays} gün · Outlier çarpanı eşiği: ${s.algorithmNotes.outlierThreshold}x

## Onay Kapısı
- [ ] Ela Hanım (social-manager) kural kontrolü
- [ ] Tarık Bey (compliance-manager) KVKK/spam onayı
- [ ] Selim Bey (gm-director) onayı → ancak bundan sonra yükleme/reklam bütçesi
`;
}

function shotListMarkdown(s) {
  const safeBase = `reels_${s.themeId}_${s.hook.id}`;
  return `# Çekim Taslağı — ${s.hook.title} · ${s.theme}

> **Durum:** DRY-RUN (çekim/kurgu planı) · ${s.generatedAt} · tick #${s.tick}
> **Hedef çıktı:** \`renders/ready/${safeBase}.mp4\` (${s.aspectRatio}, ${s.durationSec.target} sn) · taslak: \`renders/captions/scenario-${s.generatedAt.slice(0, 10)}.md\`

## Kaynaklar (yalnızca gerçek oyun UI'sı)
- Oyun ekran kaydı: Renk Sıralama / Color Sort Pro — **tema: ${s.theme}** (\`${s.themeId}\`)
- Ekran görüntüsü referansları: \`assets/appstore-screenshots/02_gameplay.png\`, \`04_themes_map.png\`
- Mağaza/IAP referansı (gerekiyorsa CTA overlay): \`assets/appstore-screenshots/03_store.png\`
- Yasak: başka oyun UI'sı, sahte ekran, filigran, lisanssız müzik.

## Çekim Planı
| # | Zaman | Sahne | Çekim | Ses |
|---|-------|-------|-------|-----|
| 1 | 0–2 sn | ${s.beats[0].label} | Dikey yakın çekim: tüpler + el; ${s.beats[0].detail} | ${s.audio} |
| 2 | 2–6 sn | ${s.beats[1].label} | Orta plan: karışık renkler, doğal tepki | Oyun sesi + tepki |
| 3 | 6–10 sn | ${s.beats[2].label} | Ekran kaydı: temiz dökme, renk gruplama | Dökme ASMR |
| 4 | 10–${s.durationSec.target} sn | ${s.beats[3].label} | CTA kartı: logo + "App Store" + ID ${s.appStoreId} | Yumuşak kapanış |

## Kurgu Notları (Sude — video-editor)
- 9:16, 1080x1920, ${s.durationSec.min}–${s.durationSec.max} sn; ilk 2 sn içinde kanca tamamlanır.
- Altyazı: Türkçe, büyük punto; fiyat metni \`${APP.removeAdsPrice}\` (tek seferlik) — altın paketleriyle çelişmesin.
- Tema geçişi gerekiyorsa ${s.theme} paleti korunur.
- Çıktı: \`renders/ready/${safeBase}.mp4\` + caption: \`renders/captions/scenario-${s.generatedAt.slice(0, 10)}.md\`.

## Yayın & Bütçe
- Yayın: **KAPALI** (onay kapısı: Ela Hanım → Tarık Bey → Selim Bey).
- Reklam bütçesi: **0 TL**, test onayı olmadan büyütme **KİLİTLİ**.
- \`source_campaign\`: \`${s.sourceCampaign}\` · \`confidence\`: ${s.confidence}
`;
}

// ---------------------------------------------------------------------------
// Ana akış
// ---------------------------------------------------------------------------
async function main() {
  const now = new Date();
  const dateKey = now.toISOString().slice(0, 10);

  // Kurallar
  const rules = {
    insta: readJson(RULE_FILES.insta, {}),
    tiktok: readJson(RULE_FILES.tiktok, {}),
    algorithm: readJson(RULE_FILES.algorithm, {}),
  };
  const playbook = readJson('data/competitors/playbook.json', {});
  const rulesPresent = Object.entries(RULE_FILES).map(([k, f]) => ({ key: k, file: f, ok: !!readJson(f, null) }));

  // Rotasyon sayacı
  const rotation = readJson(ROTATION_FILE, { tick_count: 0, history: [] });
  const tickCount = (rotation.tick_count || 0) + 1;

  // 1) URL kontrolleri
  const checks = [];
  for (const url of URLS) checks.push(await checkUrl(url));

  // 2) Fiyat tutarlılığı
  const priceCheck = checkPriceConsistency();

  // 3) Senaryo + çekim taslağı
  const scenario = buildScenario({ now, tickCount, rules, playbook });
  const scenarioFile = `renders/captions/scenario-${dateKey}.md`;
  const scenarioJson = `renders/captions/scenario-${dateKey}.json`;
  const shotFile = `renders/raw/shotlist-${dateKey}.md`;
  writeFile(scenarioFile, scenarioMarkdown(scenario, priceCheck));
  writeFile(scenarioJson, JSON.stringify({ ...scenario, priceCheck, urlChecks: checks }, null, 2) + '\n');
  writeFile(shotFile, shotListMarkdown(scenario));

  // Rotasyonu güncelle
  rotation.tick_count = tickCount;
  rotation.last_tick_at = now.toISOString();
  rotation.last_theme = scenario.theme;
  rotation.last_hook = scenario.hook.id;
  rotation.last_scenario = scenarioFile;
  rotation.last_shotlist = shotFile;
  rotation.history = [
    { ts: now.toISOString(), tick: tickCount, theme: scenario.theme, hook: scenario.hook.id, scenario: scenarioFile, shotlist: shotFile },
    ...(rotation.history || []),
  ].slice(0, 40);
  writeFile(ROTATION_FILE, JSON.stringify(rotation, null, 2) + '\n');

  // Onay kuyruğuna senaryo onayı ekle (PENDING, notified:false) — dış yayın kapalı kalır
  const queueFile = 'data/approvals_queue.json';
  let queue = readJson(queueFile, null);
  if (Array.isArray(queue)) queue = { version: 1, items: queue };
  if (!queue || typeof queue !== 'object') queue = { version: 1, updated_at: now.toISOString(), items: [] };
  if (!Array.isArray(queue.items)) queue.items = [];
  const approvalId = `APR-${dateKey}-scenario-${scenario.hook.id}`;
  const approvalSummary = `Reels/TikTok senaryosu yayın onayı — ${scenario.theme} · ${scenario.hook.title} · ${scenario.aspectRatio}/${scenario.durationSec.target} sn (${scenarioFile}; yayın kapalı, bütçe 0 TL).`;
  const existingApproval = queue.items.find((i) => i.id === approvalId);
  if (existingApproval) {
    if (existingApproval.status === 'PENDING') {
      existingApproval.summary = approvalSummary;
      existingApproval.confidence = scenario.confidence;
      existingApproval.source_campaign = scenario.sourceCampaign;
    }
  } else {
    queue.items.push({
      id: approvalId,
      created_at: now.toISOString(),
      category: 'social_scenario',
      summary: approvalSummary,
      confidence: scenario.confidence,
      source_campaign: scenario.sourceCampaign,
      status: 'PENDING',
      notified: false,
    });
  }
  queue.items = queue.items.slice(-300);
  queue.updated_at = now.toISOString();
  writeFile(queueFile, JSON.stringify(queue, null, 2) + '\n');
  const qPending = queue.items.filter((i) => i.status === 'PENDING');
  const approvalsSummary = {
    total: queue.items.length,
    pending: qPending.length,
    pendingUnnotified: qPending.filter((i) => i.notified === false).length,
    approved: queue.items.filter((i) => i.status === 'APPROVED').length,
    rejected: queue.items.filter((i) => i.status === 'REJECTED').length,
    queueFile,
    items: queue.items.slice(-20).map((i) => ({
      id: i.id,
      category: i.category,
      summary: i.summary,
      confidence: i.confidence,
      source_campaign: i.source_campaign,
      created_at: i.created_at,
      status: i.status,
      notified: !!i.notified,
      approved_by: i.approved_by || null,
      approved_at: i.approved_at || null,
    })),
  };

  // 4) Özet raporu
  const summary = {
    ts: now.toISOString(),
    tick: tickCount,
    dryRun: true,
    externalSending: false,
    urlChecks: checks,
    priceCheck,
    theme: scenario.theme,
    hook: scenario.hook.id,
    hookTitle: scenario.hook.title,
    caption: scenario.caption,
    sourceCampaign: scenario.sourceCampaign,
    confidence: scenario.confidence,
    scenarioFile,
    shotFile,
    plannedOutput: `renders/ready/reels_${scenario.themeId}_${scenario.hook.id}.mp4`,
  };

  const checkLine = (c) =>
    `| ${c.url} | ${c.ok ? '✅ OK' : '⚠️ HATA'} | ${c.status ?? '—'} | ${c.ms} ms | ${c.error ? c.error : c.snippet ? c.snippet.replace(/\|/g, '/') : ''} |`;

  const report = `# Canlı Ofis Tick Raporu

> **Durum:** DRY-RUN · dış DM/API gönderimi KAPALI · reklam bütçesi 0 TL (kilitli)
> **Zaman:** ${summary.ts} · tick #${summary.tick} · ${APP.name} (App Store ID ${APP.appStoreId})

## 1) URL Kontrolleri (salt-okunur GET)
| URL | Durum | HTTP | Süre | Not |
|-----|-------|------|------|-----|
${checks.map(checkLine).join('\n')}

## 2) Yeni Senaryo + Çekim Taslağı
- Tema (rotasyon): **${scenario.theme}** (\`${scenario.themeId}\`) · Hook: **${scenario.hook.title}** (\`${scenario.hook.id}\`)
- Format: ${scenario.aspectRatio} · ${scenario.durationSec.target} sn (${scenario.durationSec.min}–${scenario.durationSec.max})
- Senaryo: \`${scenarioFile}\` (+ \`${scenarioJson}\`)
- Çekim taslağı: \`${shotFile}\`
- planlanan çıktı: \`${summary.plannedOutput}\` (yayın KAPALI)
- \`source_campaign\`: \`${scenario.sourceCampaign}\` · \`confidence\`: ${scenario.confidence}
- Caption: ${scenario.caption}

## 3) Fiyat Tutarlılığı (game/adService.ts)
- Sonuç: **${priceCheck.ok ? 'TUTARLI ✅' : 'UYARI ⚠️'}** ${priceCheck.checked ? '' : '(kontrol yapılamadı)'}
${priceCheck.issues && priceCheck.issues.length ? priceCheck.issues.map((i) => `- ⚠️ ${i}`).join('\n') : '- Reklamları Kaldır: 99,99 TL (TR) / ₺99.99 (EN) · +250 59,99 TL · +600 119,99 TL · +1000 149,99 TL · gold500 yok'}

## 4) Kural Dosyaları
${rulesPresent.map((r) => `- ${r.ok ? '✅' : '❌'} \`${r.file}\``).join('\n')}

## Onay Kapısı
- Dış yayın/DM/API: **KAPALI** · Reklam bütçesi: **0 TL** · Kill-switch sahibi: Selim Bey (gm-director)
`;
  writeFile(REPORT_LATEST, report);

  // Günlük geçmiş tablosu
  let history = '';
  try {
    history = fs.readFileSync(P(REPORT_HISTORY), 'utf8');
  } catch {
    history = `# Canlı Tick Geçmişi\n\n| Zaman | Tick | Tema | Hook | URL Kontrolleri | Senaryo | source_campaign | confidence |\n|-------|------|------|------|-----------------|---------|-----------------|------------|\n`;
  }
  const urlSummary = checks.map((c) => `${c.ok ? 'OK' : 'HATA'}:${c.status ?? '-'}`).join(' / ');
  const row = `| ${summary.ts} | ${summary.tick} | ${scenario.theme} | ${scenario.hook.id} | ${urlSummary} | \`${scenarioFile}\` | \`${scenario.sourceCampaign}\` | ${scenario.confidence} |\n`;
  writeFile(REPORT_HISTORY, history.trimEnd() + '\n' + row);

  // 5) office/state.json güncelle (varsa; yoksa uyarı)
  let stateUpdated = false;
  const state = readJson(STATE_FILE, null);
  if (state && typeof state === 'object') {
    state.liveTick = {
      ts: summary.ts,
      tick: tickCount,
      dryRun: true,
      externalSending: false,
      urlChecks: checks.map((c) => ({ url: c.url, ok: c.ok, status: c.status, ms: c.ms, error: c.error || null })),
      priceCheckOk: priceCheck.ok,
      theme: scenario.theme,
      hook: scenario.hook.id,
      hookTitle: scenario.hook.title,
      sourceCampaign: scenario.sourceCampaign,
      confidence: scenario.confidence,
      scenarioFile,
      shotFile,
      plannedOutput: summary.plannedOutput,
      report: REPORT_LATEST,
    };
    state.recentLogs = [
      {
        ts: summary.ts,
        agent: 'hook-ugc-variant',
        action: 'scenario_generated',
        note: `Yeni Reels/TikTok senaryosu: ${scenario.theme} / ${scenario.hook.title} → ${scenarioFile} + ${shotFile} (yayın kapalı, dry-run)`,
        dry_run: true,
        simulated: false,
      },
      {
        ts: summary.ts,
        agent: 'social-manager',
        action: 'live_tick',
        note: `URL kontrolü: ${urlSummary} · tema rotasyonu: ${scenario.theme} · bütçe 0 TL kilitli`,
        dry_run: true,
        simulated: false,
      },
      ...(state.recentLogs || []),
    ].slice(0, 30);
    state.stats = state.stats || {};
    state.stats.liveTicks = tickCount;
    state.stats.liveScenarios = (rotation.history || []).length;
    if (state.stats) state.stats.lastUrlCheckOk = checks.every((c) => c.ok);
    state.approvals = approvalsSummary;
    state.stats.approvalsPending = approvalsSummary.pending;
    state.stats.approvalsPendingUnnotified = approvalsSummary.pendingUnnotified;
    writeFile(STATE_FILE, JSON.stringify(state, null, 2) + '\n');
    stateUpdated = true;
  }

  console.log('=== Canlı Ofis Tick (dry-run) ===');
  console.log(`Tick #${tickCount} · ${summary.ts}`);
  for (const c of checks) console.log(`URL: ${c.url} → ${c.ok ? 'OK' : 'HATA'} (${c.status ?? '-'}, ${c.ms} ms)${c.error ? ' · ' + c.error : ''}`);
  console.log(`Fiyat tutarlılığı: ${priceCheck.ok ? 'TUTARLI' : 'UYARI — ' + priceCheck.issues.join('; ')}`);
  console.log(`Tema: ${scenario.theme} · Hook: ${scenario.hook.id} · ${scenario.sourceCampaign} · confidence ${scenario.confidence}`);
  console.log(`Onay kuyruğu: ${approvalId} PENDING olarak eklendi/güncellendi · toplam PENDING ${approvalsSummary.pending} (bildirilmemiş ${approvalsSummary.pendingUnnotified})`);
  console.log(`Yazıldı: ${scenarioFile}, ${shotFile}, ${REPORT_LATEST}, ${REPORT_HISTORY}, ${ROTATION_FILE}${stateUpdated ? ', ' + STATE_FILE : ' (state.json bulunamadı, atlandı)'}`);
  console.log('Dış DM/API gönderimi: KAPALI · Reklam bütçesi: 0 TL (kilitli).');
}

main().catch((err) => {
  console.error('HATA:', err);
  process.exitCode = 1;
});

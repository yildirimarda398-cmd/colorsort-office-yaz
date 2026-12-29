#!/usr/bin/env node
// renders/ şablon doğrulayıcı (dry-run, salt-okunur, harici bağımlılık yok).
// Kontroller:
//   - renders/captions/scenario-YYYY-MM-DD.json + .md ve renders/raw/shotlist-YYYY-MM-DD.md şablonu
//   - JSON geçerliliği, zorunlu alanlar, 9:16, 10–15 sn, ilk 2 sn kanca, tema rotasyonu, App Store ID
//   - Caption fiyat tutarlılığı (99 TL / 99,99 TL, altın paketleri, gold500 yok)
//   - 0 TL bütçe + dry-run + dış yayın kapalı + manuel onay kapısı (3 onay kutusu)
//   - game/adService.ts güncel fiyatlarıyla priceCheck tazeliği
//   - data/social_rotation.json ile senaryo/çekim taslağı tutarlılığı
// Kullanım: node scripts/validate-renders.mjs [--date YYYY-MM-DD]
// Bu script hiçbir dosyayı değiştirmez ve hiçbir ağ çağrısı yapmaz.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (...parts) => path.join(ROOT, ...parts);

const args = process.argv.slice(2);
const dateArgIdx = args.indexOf('--date');
const DATE_FILTER = dateArgIdx >= 0 ? args[dateArgIdx + 1] : null;

const APP_NAME = 'Renk Sıralama / Color Sort Pro';
const APP_STORE_ID = '6850831745';
const REMOVE_ADS_SHORT = '99 TL';
const COIN_PACKS = ['+250 59,99 TL', '+600 119,99 TL', '+1000 149,99 TL'];
const HASHTAGS = ['#renksıralama', '#colorsort', '#renkbulmaca', '#puzzlegame', '#reels', '#tatminedici'];
const THEME_ID = { Gece: 'night', Mermer: 'marble', Bakır: 'copper', Obsidyen: 'obsidian' };
const HOOK_IDS = ['wrong-move', 'satisfying-pour', 'ugc-challenge', 'theme-showcase'];
const BEAT_LABELS = ['Kanca', 'Gerilim', 'Çözüm', 'CTA'];
const BEAT_AT = [0, 2, 6, 10];

const errors = [];
const warnings = [];
const err = (file, msg) => errors.push(`${file}: ${msg}`);
const warn = (file, msg) => warnings.push(`${file}: ${msg}`);

const readJsonLoose = (rel) => {
  try {
    return { ok: true, value: JSON.parse(fs.readFileSync(P(rel), 'utf8')) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
};
const readText = (rel) => {
  try {
    return fs.readFileSync(P(rel), 'utf8');
  } catch {
    return null;
  }
};
// "`gold500` yok" açıklaması yasaklı ürün referansı değildir; kalan her geçiş yasaktır.
const hasForbiddenGold = (text) => /gold500|Altin\s*500/i.test(text.replace(/`?gold500`?\s*yok\.?/gi, ''));

// ---------------------------------------------------------------------------
// Kaynaklar: kural dosyaları + adService fiyatları
// ---------------------------------------------------------------------------
const instaRules = readJsonLoose('data/insta_reklam_rules.json');
const tiktokRules = readJsonLoose('data/tiktok_insta_reklam_rules.json');
if (!instaRules.ok) err('data/insta_reklam_rules.json', `bozuk JSON: ${instaRules.error}`);
if (!tiktokRules.ok) err('data/tiktok_insta_reklam_rules.json', `bozuk JSON: ${tiktokRules.error}`);
const rules = {
  insta: instaRules.ok ? instaRules.value : {},
  tiktok: tiktokRules.ok ? tiktokRules.value : {},
};
const rotationOrder =
  (rules.insta.theme_rotation && rules.insta.theme_rotation.order) ||
  ['Gece', 'Mermer', 'Bakır', 'Obsidyen'];
const durationRule = (rules.insta.format && rules.insta.format.duration_sec) || { min: 10, max: 15 };
const ruleBeats = (rules.tiktok.hook_structure && rules.tiktok.hook_structure.beats) || [];

// adService.ts güncel fiyatları (salt-okunur)
let adSrc = '';
try {
  adSrc = fs.readFileSync(P('game', 'adService.ts'), 'utf8');
} catch {
  err('game/adService.ts', 'okunamadı — priceCheck tazeliği doğrulanamadı');
}
let expectedPrice = null;
if (adSrc) {
  const rmTr = (adSrc.match(/REMOVE_ADS_PRICE\s*=\s*'([^']+)'/) || [])[1] || null;
  const rmEn = (adSrc.match(/REMOVE_ADS_PRICE_EN\s*=\s*'([^']+)'/) || [])[1] || null;
  const issues = [];
  if (!rmTr || !/99[,.]99/.test(rmTr)) issues.push(`Reklamları Kaldır TR fiyatı beklenen 99,99 TL değil: "${rmTr}"`);
  if (!rmEn || !/99[,.]99/.test(rmEn)) issues.push(`Reklamları Kaldır EN fiyatı beklenen ₺99.99 değil: "${rmEn}"`);
  for (const [coins, price] of [[250, '59,99 TL'], [600, '119,99 TL'], [1000, '149,99 TL']]) {
    const re = new RegExp(`coins:\\s*${coins}\\s*,[\\s\\S]{0,120}?priceLabel:\\s*'([^']+)'`);
    const found = (adSrc.match(re) || [])[1];
    if (found !== price) issues.push(`+${coins} fiyatı beklenen "${price}", bulunan "${found || 'yok'}"`);
  }
  if (/gold500|Altin\s*500/i.test(adSrc)) issues.push('gold500 / Altin 500 referansı bulundu (olmamalı)');
  expectedPrice = { ok: issues.length === 0, removeAdsTr: rmTr, removeAdsEn: rmEn, issues };
}

// ---------------------------------------------------------------------------
// Senaryo dosyaları
// ---------------------------------------------------------------------------
const captionsDir = P('renders', 'captions');
if (!fs.existsSync(captionsDir)) {
  err('renders/captions', 'dizin yok');
}

let scenarioFiles = [];
if (fs.existsSync(captionsDir)) {
  scenarioFiles = fs
    .readdirSync(captionsDir)
    .filter((f) => /^scenario-\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort();
}
if (DATE_FILTER) {
  scenarioFiles = scenarioFiles.filter((f) => f === `scenario-${DATE_FILTER}.json`);
  if (!scenarioFiles.length) err('renders/captions', `--date ${DATE_FILTER} için scenario JSON bulunamadı`);
} else if (!scenarioFiles.length) {
  err('renders/captions', 'hiç scenario-YYYY-MM-DD.json bulunamadı');
}

const rotation = readJsonLoose('data/social_rotation.json');
if (!rotation.ok) err('data/social_rotation.json', `bozuk JSON: ${rotation.error}`);
const rotationData = rotation.ok ? rotation.value : null;

let latestScenario = null;

for (const jsonName of scenarioFiles) {
  const dateKey = jsonName.match(/^scenario-(\d{4}-\d{2}-\d{2})\.json$/)[1];
  const jsonRel = `renders/captions/${jsonName}`;
  const mdRel = `renders/captions/scenario-${dateKey}.md`;
  const shotRel = `renders/raw/shotlist-${dateKey}.md`;
  const jsonRaw = readText(jsonRel);
  let s = null;
  try {
    s = JSON.parse(jsonRaw);
  } catch (e) {
    err(jsonRel, `bozuk JSON: ${e.message}`);
    continue;
  }
  if (!s || typeof s !== 'object' || Array.isArray(s)) {
    err(jsonRel, 'kök obje olmalı');
    continue;
  }

  const need = (cond, msg) => {
    if (!cond) err(jsonRel, msg);
  };
  const nonEmpty = (v) => typeof v === 'string' && v.trim().length > 0;

  // Temel alanlar
  need(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(s.generatedAt || ''), 'generatedAt ISO8601 UTC değil');
  if (typeof s.generatedAt === 'string') {
    need(s.generatedAt.slice(0, 10) === dateKey, `generatedAt tarihi (${s.generatedAt.slice(0, 10)}) dosya adıyla (${dateKey}) uyuşmuyor`);
  }
  need(Number.isInteger(s.tick) && s.tick >= 1, 'tick pozitif tam sayı olmalı');
  need(rotationOrder.includes(s.theme), `theme rotasyon listesinde yok: "${s.theme}"`);
  if (rotationOrder.includes(s.theme)) {
    need(s.themeId === THEME_ID[s.theme], `themeId "${s.themeId}" beklenen "${THEME_ID[s.theme]}"`);
    const expectedIdx = (s.tick - 1) % rotationOrder.length;
    need(
      s.themeRotation && Array.isArray(s.themeRotation.order) &&
        s.themeRotation.order.join('|') === rotationOrder.join('|') &&
        s.themeRotation.index === expectedIdx &&
        s.themeRotation.index === rotationOrder.indexOf(s.theme),
      `themeRotation hatalı (beklenen index ${expectedIdx}, bulunan ${s.themeRotation && s.themeRotation.index})`
    );
  }

  // Hook
  const h = s.hook;
  need(h && typeof h === 'object', 'hook alanı yok');
  if (h && typeof h === 'object') {
    need(HOOK_IDS.includes(h.id), `hook.id geçersiz: "${h.id}"`);
    for (const k of ['id', 'title', 'hook', 'tension', 'payoff', 'cta', 'audio']) {
      need(nonEmpty(h[k]), `hook.${k} boş/eksik`);
    }
  }

  // Format / platform
  need(Array.isArray(s.platforms) && s.platforms.includes('tiktok') && s.platforms.includes('instagram_reels'), 'platformlar tiktok + instagram_reels olmalı');
  need(s.aspectRatio === '9:16', `aspectRatio 9:16 değil: "${s.aspectRatio}"`);
  const d = s.durationSec || {};
  need(d.min === durationRule.min && d.max === durationRule.max, `durationSec min/max kurala uymuyor (${d.min}-${d.max})`);
  need(typeof d.target === 'number' && d.target >= d.min && d.target <= d.max, `durationSec.target aralık dışında: ${d.target}`);
  need(typeof d.target === 'number' && d.target >= 10 && d.target <= 15, `süre hedefi 10–15 sn dışında: ${d.target}`);

  // Beats
  need(Array.isArray(s.beats) && s.beats.length === BEAT_LABELS.length, `beats ${BEAT_LABELS.length} adet olmalı`);
  if (Array.isArray(s.beats)) {
    s.beats.forEach((b, i) => {
      need(b && typeof b === 'object', `beats[${i}] obje değil`);
      if (b && typeof b === 'object') {
        need(b.label === BEAT_LABELS[i], `beats[${i}].label beklenen "${BEAT_LABELS[i]}", bulunan "${b.label}"`);
        need(b.at === BEAT_AT[i], `beats[${i}].at beklenen ${BEAT_AT[i]}, bulunan ${b.at}`);
        need(nonEmpty(b.detail), `beats[${i}].detail boş`);
      }
    });
    need(s.beats[0] && s.beats[0].at === 0, 'ilk kanca 0.0 sn değil');
    if (h && typeof h === 'object') {
      need(s.beats[0] && s.beats[0].detail === h.hook, 'beats[0].detail hook.hook ile uyuşmuyor');
      need(s.beats[1] && s.beats[1].detail === h.tension, 'beats[1].detail hook.tension ile uyuşmuyor');
      need(s.beats[2] && s.beats[2].detail === h.payoff, 'beats[2].detail hook.payoff ile uyuşmuyor');
      need(s.beats[3] && s.beats[3].detail === h.cta, 'beats[3].detail hook.cta ile uyuşmuyor');
    }
  }
  need(Array.isArray(s.ruleBeatReference) && s.ruleBeatReference.length === ruleBeats.length, 'ruleBeatReference kural beats ile aynı uzunlukta değil');
  if (Array.isArray(s.ruleBeatReference) && ruleBeats.length) {
    s.ruleBeatReference.forEach((b, i) => {
      need(b && b.at_sec === ruleBeats[i].at_sec && b.label === ruleBeats[i].label, `ruleBeatReference[${i}] kural dosyasıyla uyuşmuyor`);
    });
  }

  // Caption / fiyat / hashtag
  need(nonEmpty(s.caption), 'caption boş');
  if (nonEmpty(s.caption)) {
    need(s.caption.includes(h && h.hook), 'caption hook metnini içermiyor');
    need(s.caption.includes(APP_NAME), 'caption uygulama adını içermiyor');
    need(s.caption.includes(`ID ${APP_STORE_ID}`), 'caption App Store ID içermiyor');
    need(s.caption.includes(`Reklamları Kaldır ${REMOVE_ADS_SHORT}`), 'caption "Reklamları Kaldır 99 TL" içermiyor');
    need(s.caption.includes('tek seferlik') && s.caption.includes('abonelik yok'), 'caption tek seferlik / abonelik yok ibaresi eksik');
    for (const pack of COIN_PACKS) need(s.caption.includes(pack), `caption altın paketi eksik: ${pack}`);
    need(!/gold500|Altin\s*500/i.test(s.caption), 'caption gold500/Altin 500 içeriyor (yasak)');
    for (const tag of HASHTAGS) need(s.caption.includes(tag), `caption hashtag eksik: ${tag}`);
  }
  need(Array.isArray(s.hashtags) && HASHTAGS.every((t) => s.hashtags.includes(t)), 'hashtags eksik/hatalı');
  need(nonEmpty(s.audio) && s.audio === (h && h.audio), 'audio hook.audio ile uyuşmuyor');
  need(nonEmpty(s.cta) && s.cta === (h && h.cta), 'cta hook.cta ile uyuşmuyor');
  need(s.appStoreId === APP_STORE_ID, `appStoreId "${s.appStoreId}" beklenen ${APP_STORE_ID}`);
  const expectedCampaign = `colorsort_live_${dateKey.replace(/-/g, '')}_${h && h.id}`;
  need(s.sourceCampaign === expectedCampaign, `sourceCampaign "${s.sourceCampaign}" beklenen "${expectedCampaign}"`);
  need(typeof s.confidence === 'number' && s.confidence >= 0 && s.confidence <= 1, `confidence 0–1 aralığında değil: ${s.confidence}`);

  // Güvenlik: 0 TL bütçe + dry-run + manuel onay
  need(s.dryRun === true, 'dryRun true olmalı');
  need(s.externalPublish === false, 'externalPublish false olmalı');
  const b = s.budget || {};
  need(b.dailyBudgetTry === 0, `budget.dailyBudgetTry 0 olmalı (bulunan ${b.dailyBudgetTry})`);
  need(b.scaleLocked === true, 'budget.scaleLocked true olmalı');
  need(b.testApprovalRequired === true, 'budget.testApprovalRequired true olmalı');

  // Algoritma notları
  const an = s.algorithmNotes || {};
  for (const k of ['first2Sec', 'primarySignal', 'negativeSignalGuard', 'nicheBridge']) {
    need(nonEmpty(an[k]), `algorithmNotes.${k} boş/eksik`);
  }
  need(typeof an.formatHalfLifeDays === 'number' && an.formatHalfLifeDays > 0, 'algorithmNotes.formatHalfLifeDays geçersiz');
  need(typeof an.outlierThreshold === 'number' && an.outlierThreshold > 0, 'algorithmNotes.outlierThreshold geçersiz');
  need(Array.isArray(s.playbookHooks), 'playbookHooks dizi olmalı');

  // priceCheck tazeliği (game/adService.ts)
  const pc = s.priceCheck;
  need(pc && typeof pc === 'object', 'priceCheck alanı yok');
  if (pc && typeof pc === 'object' && expectedPrice) {
    need(pc.checked === true, 'priceCheck.checked true olmalı');
    need(pc.ok === expectedPrice.ok, `priceCheck.ok bayat: "${pc.ok}", güncel adService sonucu "${expectedPrice.ok}"`);
    need(pc.removeAdsTr === expectedPrice.removeAdsTr, `priceCheck.removeAdsTr bayat: "${pc.removeAdsTr}", güncel "${expectedPrice.removeAdsTr}"`);
    need(pc.removeAdsEn === expectedPrice.removeAdsEn, `priceCheck.removeAdsEn bayat: "${pc.removeAdsEn}", güncel "${expectedPrice.removeAdsEn}"`);
    const issues = Array.isArray(pc.issues) ? pc.issues : [];
    need(JSON.stringify(issues) === JSON.stringify(expectedPrice.issues), 'priceCheck.issues güncel adService sonucuyla uyuşmuyor');
  }
  need(Array.isArray(s.urlChecks) && s.urlChecks.length > 0, 'urlChecks boş/eksik');

  // Markdown senaryo
  const md = readText(mdRel);
  if (md === null) {
    err(mdRel, 'eksik dosya (scenario .md bulunamadı)');
  } else {
    const mustHave = [
      ['# Reels/TikTok Senaryosu', 'başlık'],
      ['**Durum:** DRY-RUN', 'DRY-RUN durum satırı'],
      ['reklam bütçesi 0 TL (kilitli)', '0 TL bütçe ibaresi'],
      [`**source_campaign:** \`${s.sourceCampaign}\``, 'source_campaign'],
      [`**confidence:** ${s.confidence}`, 'confidence'],
      ['## Format', 'Format bölümü'],
      ['## Akış (beats)', 'Akış bölümü'],
      ['## Caption', 'Caption bölümü'],
      ['## Fiyat & Uyum', 'Fiyat & Uyum bölümü'],
      ['## Algoritma Notları', 'Algoritma Notları bölümü'],
      ['## Onay Kapısı', 'Onay Kapısı bölümü'],
      ['- [ ] Ela Hanım (social-manager)', 'onay maddesi 1'],
      ['- [ ] Tarık Bey (compliance-manager)', 'onay maddesi 2'],
      ['- [ ] Selim Bey (gm-director)', 'onay maddesi 3'],
      ['test onayı olmadan bütçe büyütme', 'bütçe kilidi notu'],
    ];
    for (const [needle, label] of mustHave) {
      if (!md.includes(needle)) err(mdRel, `şablon öğesi eksik: ${label} ("${needle}")`);
    }
    if (!md.includes(s.theme)) err(mdRel, 'tema adı JSON ile uyuşmuyor');
    if (h && !md.includes(h.title)) err(mdRel, 'hook başlığı JSON ile uyuşmuyor');
    if (h && !md.includes(`\`${h.id}\``)) err(mdRel, 'hook id JSON ile uyuşmuyor');
    if (s.caption && !md.includes(s.caption)) err(mdRel, 'caption metni JSON ile birebir uyuşmuyor');
    if (Array.isArray(s.beats)) {
      for (const beat of s.beats) {
        const line = `- **${Number(beat.at).toFixed(1)} sn — ${beat.label}:** ${beat.detail}`;
        if (!md.includes(line)) err(mdRel, `beat satırı eksik/farklı: ${beat.label}`);
      }
    }
    if (s.priceCheck && s.priceCheck.ok === true && /UYARI:/.test(md)) {
      err(mdRel, 'fiyat durumu çelişkili: JSON priceCheck.ok=true iken MD UYARI içeriyor');
    }
    if (s.priceCheck && s.priceCheck.ok === false && !/UYARI:/.test(md)) {
      err(mdRel, 'fiyat durumu çelişkili: JSON priceCheck.ok=false iken MD UYARI içermiyor');
    }
    if (hasForbiddenGold(md)) err(mdRel, 'yasaklı gold500 / Altin 500 referansı var');
    if (!md.includes(`\`gold500\` yok`)) warn(mdRel, '"gold500 yok" notu eksik');
  }

  // Markdown çekim taslağı
  const shot = readText(shotRel);
  if (shot === null) {
    err(shotRel, 'eksik dosya (shotlist .md bulunamadı)');
  } else {
    const readyBase = `renders/ready/reels_${s.themeId}_${h && h.id}.mp4`;
    const mustHave = [
      ['# Çekim Taslağı', 'başlık'],
      ['**Durum:** DRY-RUN', 'DRY-RUN durum satırı'],
      ['## Kaynaklar (yalnızca gerçek oyun UI\'sı)', 'Kaynaklar bölümü'],
      ['## Çekim Planı', 'Çekim Planı bölümü'],
      ['## Kurgu Notları (Sude — video-editor)', 'Kurgu Notları bölümü'],
      ['## Yayın & Bütçe', 'Yayın & Bütçe bölümü'],
      ['Yayın: **KAPALI**', 'yayın kapalı ibaresi'],
      ['onay kapısı: Ela Hanım → Tarık Bey → Selim Bey', 'onay kapısı sırası'],
      ['Reklam bütçesi: **0 TL**', '0 TL bütçe ibaresi'],
      ['test onayı olmadan büyütme **KİLİTLİ**', 'bütçe kilidi ibaresi'],
      [readyBase, 'hedef çıktı dosyası'],
      [`renders/captions/scenario-${dateKey}.md`, 'senaryo referansı'],
      [`**tema: ${s.theme}**`, 'tema'],
      [`\`${s.themeId}\``, 'themeId'],
      [s.sourceCampaign, 'source_campaign'],
      [`\`confidence\`: ${s.confidence}`, 'confidence'],
    ];
    for (const [needle, label] of mustHave) {
      if (!shot.includes(needle)) err(shotRel, `şablon öğesi eksik: ${label} ("${needle}")`);
    }
    if (h && !shot.includes(h.title)) err(shotRel, 'hook başlığı JSON ile uyuşmuyor');
    const rows = (shot.match(/^\| [1-4] \|/gm) || []).length;
    if (rows !== 4) err(shotRel, `Çekim Planı tablosunda 4 satır beklenirken ${rows} bulundu`);
    if (hasForbiddenGold(shot)) err(shotRel, 'yasaklı gold500 / Altin 500 referansı var');
    if (!shot.includes(`render yapılmaz`) && /renders\/ready\/.*\.mp4/.test(shot) && !shot.includes('DRY-RUN')) {
      warn(shotRel, 'dry-run ibaresi zayıf');
    }
  }

  // Rotasyon tutarlılığı (en son senaryo)
  if (rotation.ok && rotationData) {
    const hist = Array.isArray(rotationData.history) ? rotationData.history : [];
    const entry = hist.find((x) => x && x.ts === s.generatedAt);
    if (!entry) {
      err('data/social_rotation.json', `senaryo generatedAt (${s.generatedAt}) rotasyon geçmişinde yok`);
    } else {
      if (entry.tick !== s.tick) err('data/social_rotation.json', `geçmiş tick ${entry.tick}, senaryo tick ${s.tick}`);
      if (entry.theme !== s.theme) err('data/social_rotation.json', `geçmiş tema ${entry.theme}, senaryo tema ${s.theme}`);
      if (entry.hook !== (h && h.id)) err('data/social_rotation.json', `geçmiş hook ${entry.hook}, senaryo hook ${h && h.id}`);
      if (entry.scenario !== mdRel) err('data/social_rotation.json', `geçmiş scenario yolu ${entry.scenario}, beklenen ${mdRel}`);
      if (entry.shotlist !== shotRel) err('data/social_rotation.json', `geçmiş shotlist yolu ${entry.shotlist}, beklenen ${shotRel}`);
    }
  }

  if (!latestScenario || s.generatedAt > latestScenario.generatedAt) latestScenario = s;
}

if (rotation.ok && rotationData && latestScenario) {
  if (rotationData.tick_count !== latestScenario.tick) {
    err('data/social_rotation.json', `tick_count ${rotationData.tick_count}, en son senaryo tick ${latestScenario.tick}`);
  }
  if (rotationData.last_theme !== latestScenario.theme) {
    err('data/social_rotation.json', `last_theme ${rotationData.last_theme}, en son senaryo tema ${latestScenario.theme}`);
  }
  if (rotationData.last_hook !== (latestScenario.hook && latestScenario.hook.id)) {
    err('data/social_rotation.json', `last_hook ${rotationData.last_hook}, en son senaryo hook ${latestScenario.hook && latestScenario.hook.id}`);
  }
  if (rotationData.last_scenario && !fs.existsSync(P(rotationData.last_scenario))) {
    err('data/social_rotation.json', `last_scenario dosyası yok: ${rotationData.last_scenario}`);
  }
  if (rotationData.last_shotlist && !fs.existsSync(P(rotationData.last_shotlist))) {
    err('data/social_rotation.json', `last_shotlist dosyası yok: ${rotationData.last_shotlist}`);
  }
}

// ---------------------------------------------------------------------------
// Rapor
// ---------------------------------------------------------------------------
console.log('=== renders/ şablon doğrulaması (salt-okunur, dry-run) ===');
console.log(`İncelenen senaryo: ${scenarioFiles.length ? scenarioFiles.join(', ') : '(yok)'}`);
if (latestScenario) {
  console.log(`Son senaryo: tick #${latestScenario.tick} · ${latestScenario.theme} · ${latestScenario.hook && latestScenario.hook.id} · confidence ${latestScenario.confidence}`);
}
if (warnings.length) {
  console.log(`\nUyarılar (${warnings.length}):`);
  for (const w of warnings) console.log('  - ' + w);
}
if (errors.length) {
  console.error(`\nHATALAR (${errors.length}):`);
  for (const e of errors) console.error('  - ' + e);
  console.error('\nŞablon doğrulaması BAŞARISIZ.');
  process.exit(1);
}
console.log('\nŞablon doğrulaması GEÇTİ (0 TL bütçe + manuel onay kapısı korunuyor; dosya değiştirilmedi).');

#!/usr/bin/env node
// logs/ ve data/ dosyalarını okuyup office/state.json üretir (sanal ofis için).
// Yapı v2: 1 GM (Selim Bey) + 6 Müdür + 22 Uzman = 29 kişi · 6 departman.
// Harici bağımlılık yok. Salt-okunur girdi; yalnızca office/state.json yazar.
// Kullanım: node scripts/office-status.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'office', 'state.json');

// ---------------------------------------------------------------------------
// Kadro (sabit isimler) — .claude/agents/ altındaki dosyalarla birebir
// ---------------------------------------------------------------------------
const GM = {
  id: 'gm-director',
  name: 'Selim Bey',
  role: 'Genel Müdür (GM)',
  file: '.claude/agents/gm-director.md',
  reportsTo: 'Arda (kurucu)',
  summary: '300 kişilik hedefin sahibi, onay kapısı ve kill-switch yetkilisi.',
};

const DEPARTMENTS = [
  {
    id: 'data',
    name: 'Veri & Analitik',
    color: '#3B82F6',
    manager: { id: 'data-manager', file: 'data-manager.md', name: 'Metin Bey', role: 'Veri Müdürü', summary: '300 kişilik hedef listesini, retention sinyallerini ve haftalık raporu yönetir.' },
    agents: [
      { id: 'lead-scout', file: 'lead-scout.md', name: 'Ece', role: 'Lead Avcısı', summary: 'Hedef kitle lead\'lerini toplar, 300 kişilik listeyi besler.' },
      { id: 'retention-league-sync', file: 'retention-league-sync.md', name: 'Kaan', role: 'Lig & Retention Senkronu', summary: 'Lig, görev ve giriş serisi sinyallerini raporlar.' },
      { id: 'weekly-reporter', file: 'weekly-reporter.md', name: 'Defne', role: 'Haftalık Rapor Editörü', summary: 'reports/weekly-300.md haftalık raporunu derler.' },
    ],
  },
  {
    id: 'outreach',
    name: 'Outreach',
    color: '#22C55E',
    manager: { id: 'outreach-manager', file: 'outreach-manager.md', name: 'Hakan Bey', role: 'Outreach Müdürü', summary: 'DM/e-posta taslaklarını onay kuyruğuna hazırlar; dış gönderim kapalı.' },
    agents: [
      { id: 'copywriter', file: 'copywriter.md', name: 'Zeynep', role: 'Outreach Metin Yazarı', summary: 'Segment bazlı DM/e-posta ve TestFlight metinleri yazar.' },
      { id: 'queue-runner', file: 'queue-runner.md', name: 'Emre', role: 'Kuyruk Operatörü', summary: 'Günlük batch kuyruğunu dry-run yönetir.' },
      { id: 'follow-up-tracker', file: 'follow-up-tracker.md', name: 'Buse', role: 'Takip Takipçisi', summary: 'Yanıt/takip durumunu izler.' },
      { id: 'tester-cohort-manager', file: 'tester-cohort-manager.md', name: 'Mert', role: 'TestFlight Koort Yöneticisi', summary: 'cinar, Team, nokta gruplarını planlar.' },
    ],
  },
  {
    id: 'social',
    name: 'Sosyal & Video',
    color: '#EC4899',
    manager: {
      id: 'social-manager',
      file: 'social-manager.md',
      name: 'Ela Hanım',
      role: 'Sosyal & Video Müdürü',
      summary: 'Reels/TikTok ve reklam üretimini kural dosyalarına göre koordine eder.',
      badges: ['İNSTA REKLAM', 'TİKTOK İNSTA REKLAM', 'Algoritma'],
      ruleFiles: ['data/insta_reklam_rules.json', 'data/tiktok_insta_reklam_rules.json', 'data/algorithm_distribution_rules.json'],
    },
    agents: [
      { id: 'hook-ugc-variant', file: 'hook-ugc-variant.md', name: 'Arda', role: 'Hook & UGC Varyantçısı', summary: '3 saniyelik hook ve UGC varyantları üretir (ilk 2 sn kanca).' },
      { id: 'video-producer', file: 'video-producer.md', name: 'Kerem', role: 'Video Yapımcısı', summary: 'Gerçek oyun UI\'sından 9:16 ham klipler çeker.' },
      { id: 'video-editor', file: 'video-editor.md', name: 'Sude', role: 'Video Kurgucu', summary: '10–15 sn klipleri kurgular, renders/ready/ hazırlar.' },
      { id: 'publisher-scheduler', file: 'publisher-scheduler.md', name: 'Can', role: 'Yayın Planlayıcısı', summary: '@renk.sralama.app yayın takvimini planlar (kapalı).' },
      { id: 'reel-analytics', file: 'reel-analytics.md', name: 'İrem', role: 'Reel Analitik', summary: 'Reel metrikleri, kaydetme/paylaşım ve outlier takibi.' },
      { id: 'proof-ugc-curator', file: 'proof-ugc-curator.md', name: 'Elif', role: 'UGC Kanıt Küratörü', summary: 'İzinli sosyal kanıtları seçer.' },
    ],
  },
  {
    id: 'intel',
    name: 'Rakip İstihbarat',
    color: '#F59E0B',
    manager: { id: 'intel-manager', file: 'intel-manager.md', name: 'Burak Bey', role: 'İstihbarat Müdürü', summary: 'Rakip gözlemleri playbook ve strateji yönlendirmesine çevirir.' },
    agents: [
      { id: 'competitor-scout', file: 'competitor-scout.md', name: 'Eren', role: 'Rakip Gözcüsü', summary: 'Rakip mağaza gözlemlerini raw.jsonl\'a ekler.' },
      { id: 'trend-ad-radar', file: 'trend-ad-radar.md', name: 'Melis', role: 'Trend & Reklam Radarı', summary: 'Trend ve reklam sinyallerini tarar.' },
      { id: 'winner-loser-analyst', file: 'winner-loser-analyst.md', name: 'Yiğit', role: 'Kazanan/Kaybeden Analisti', summary: 'Kazanan/kaybeden ve çarpan (outlier) desenleri çıkarır.' },
      { id: 'strategy-router', file: 'strategy-router.md', name: 'Ceren', role: 'Strateji Yönlendiricisi', summary: 'Öncelikli görevleri departmanlara yönlendirir.' },
    ],
  },
  {
    id: 'store',
    name: 'Mağaza & ASO',
    color: '#A855F7',
    manager: { id: 'store-manager', file: 'store-manager.md', name: 'Pınar Hanım', role: 'Mağaza & ASO Müdürü', summary: 'ASO, IAP ve lokalizasyon çalışmalarını yönetir; fiyat tutarlılığını denetler.' },
    agents: [
      { id: 'aso-storefront', file: 'aso-storefront.md', name: 'Tuna', role: 'ASO & Mağaza Vitrini', summary: 'App Store metin ve görsel uyumunu denetler.' },
      { id: 'iap-paywall', file: 'iap-paywall.md', name: 'Oğuz', role: 'IAP & Paywall', summary: 'Altın paketleri ve Reklamları Kaldır (99 TL / 99,99 TL) tutarlılığı.' },
      { id: 'localization-qa', file: 'localization-qa.md', name: 'Naz', role: 'Lokalizasyon QA', summary: 'TR/EN metin tutarlılığını doğrular.' },
    ],
  },
  {
    id: 'compliance',
    name: 'QA & Uyum',
    color: '#EF4444',
    manager: { id: 'compliance-manager', file: 'compliance-manager.md', name: 'Tarık Bey', role: 'QA & Uyum Müdürü', summary: 'DM güvenlik kuralları, onay kuyruğu ve KVKK/spam denetimi.' },
    agents: [
      { id: 'qa-compliance', file: 'qa-compliance.md', name: 'Selin', role: 'QA & Uyum Denetçisi', summary: 'KVKK/reklam/yayın kurallarına uygunluğu denetler.' },
      { id: 'inbox-router', file: 'inbox-router.md', name: 'Umut', role: 'Gelen Kutusu Yönlendiricisi', summary: 'Destek e-postasını yönlendirir; riskli taslak üretmez.' },
    ],
  },
];

// ---------------------------------------------------------------------------
// Okuyucular
// ---------------------------------------------------------------------------
function readJsonl(rel) {
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      /* bozuk satır atlanır */
    }
  }
  return out;
}

function readJson(rel) {
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function readTargets() {
  const file = path.join(ROOT, 'data', 'targets_300.csv');
  const res = { total: 0, byStatus: {}, byPlatform: {}, bySegment: {} };
  if (!fs.existsSync(file)) return res;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l.trim());
  for (let i = 1; i < lines.length; i++) {
    const [, , platform, segment, status] = lines[i].split(',').map((c) => c.trim());
    if (!status) continue;
    res.total++;
    res.byStatus[status] = (res.byStatus[status] || 0) + 1;
    res.byPlatform[platform] = (res.byPlatform[platform] || 0) + 1;
    res.bySegment[segment] = (res.bySegment[segment] || 0) + 1;
  }
  return res;
}

// ---------------------------------------------------------------------------
// Durum hesaplama
// ---------------------------------------------------------------------------
const outreach = readJsonl('logs/outreach.jsonl');
const publish = readJsonl('logs/publish.jsonl');
const targets = readTargets();
const playbook = readJson('data/competitors/playbook.json') || { actions: [], hooks: [] };
const observations = readJsonl('data/competitors/raw.jsonl');

// Onay kuyruğu (data/approvals_queue.json)
const approvalsRaw = readJson('data/approvals_queue.json', { items: [] });
const approvalItems = Array.isArray(approvalsRaw) ? approvalsRaw : Array.isArray(approvalsRaw.items) ? approvalsRaw.items : [];
const pendingApprovals = approvalItems.filter((i) => i.status === 'PENDING');
const approvals = {
  total: approvalItems.length,
  pending: pendingApprovals.length,
  pendingUnnotified: pendingApprovals.filter((i) => i.notified === false).length,
  approved: approvalItems.filter((i) => i.status === 'APPROVED').length,
  rejected: approvalItems.filter((i) => i.status === 'REJECTED').length,
  queueFile: 'data/approvals_queue.json',
  items: approvalItems.slice(-20).map((i) => ({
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

const RULE_FILES = {
  insta: 'data/insta_reklam_rules.json',
  tiktok_insta: 'data/tiktok_insta_reklam_rules.json',
  algorithm: 'data/algorithm_distribution_rules.json',
};
const rulesMeta = {};
for (const [key, rel] of Object.entries(RULE_FILES)) {
  const j = readJson(rel);
  rulesMeta[key] = { file: rel, exists: !!j, title: j ? j.title : null, dryRun: j ? j.dry_run_default !== false : true };
}
const dmDraftFields = ['source_campaign', 'confidence'];

const allLogs = [
  ...outreach.map((l) => ({ ...l, _src: 'outreach' })),
  ...publish.map((l) => ({ ...l, _src: 'publish' })),
].sort((a, b) => String(b.ts || '').localeCompare(String(a.ts || '')));

const technical = (l) => l.action || l.type || 'log';
const lastLogByAgent = {};
for (const l of allLogs) {
  if (l.agent && !lastLogByAgent[l.agent]) lastLogByAgent[l.agent] = l;
}

const OUTREACH_AGENTS = new Set(['copywriter', 'queue-runner', 'follow-up-tracker', 'tester-cohort-manager']);
const SOCIAL_AGENTS = new Set(['hook-ugc-variant', 'video-producer', 'video-editor', 'publisher-scheduler', 'reel-analytics', 'proof-ugc-curator']);
const INTEL_AGENTS = new Set(['competitor-scout', 'trend-ad-radar', 'winner-loser-analyst', 'strategy-router']);

function computeStatus(id) {
  const last = lastLogByAgent[id];
  if (last) {
    if (last.status === 'error' || last.error) return 'error';
    return 'active';
  }
  if (OUTREACH_AGENTS.has(id) || id === 'outreach-manager') {
    return (targets.byStatus.queued || 0) > 0 ? 'waiting' : 'idle';
  }
  if (SOCIAL_AGENTS.has(id) || id === 'social-manager') {
    return publish.length > 0 ? 'waiting' : 'idle';
  }
  if (INTEL_AGENTS.has(id) || id === 'intel-manager') {
    return (playbook.actions || []).length > 0 ? 'active' : 'idle';
  }
  return 'idle';
}

const lastLogText = (l) => {
  if (!l) return 'Henüz log yok — görev tanımı hazır, dry-run bekliyor.';
  const flags = [l.dry_run ? 'dry-run' : 'apply', l.simulated ? 'simüle' : null].filter(Boolean).join(', ');
  return `${l.ts || ''} · ${technical(l)}${l.note ? ' — ' + l.note : ''}${flags ? ` (${flags})` : ''}`;
};

const fileExists = (rel) => fs.existsSync(path.join(ROOT, rel));
const logFields = (id) => {
  const last = lastLogByAgent[id];
  return {
    lastLog: lastLogText(last),
    lastLogTs: last ? last.ts || null : null,
    lastAction: last ? technical(last) : null,
    dryRun: last ? last.dry_run !== false : true,
  };
};

// Müdür durumu: kendi logu yoksa ekibinden türetilir
function managerStatus(managerId, agents) {
  const own = lastLogByAgent[managerId];
  if (own) return own.status === 'error' || own.error ? 'error' : 'active';
  const statuses = agents.map((a) => a.status);
  if (statuses.includes('error')) return 'error';
  if (statuses.includes('active')) return 'active';
  if (statuses.includes('waiting')) return 'waiting';
  return 'idle';
}

const departments = DEPARTMENTS.map((d) => {
  const agents = d.agents.map((a) => ({
    id: a.id,
    name: a.name,
    role: a.role,
    summary: a.summary,
    file: `.claude/agents/${d.id}/${a.file}`,
    fileExists: fileExists(`.claude/agents/${d.id}/${a.file}`),
    reportsTo: `${d.manager.name} (${d.manager.id})`,
    status: computeStatus(a.id),
    ...logFields(a.id),
  }));
  const manager = {
    id: d.manager.id,
    name: d.manager.name,
    role: d.manager.role,
    summary: d.manager.summary,
    file: `.claude/agents/${d.id}/${d.manager.file}`,
    fileExists: fileExists(`.claude/agents/${d.id}/${d.manager.file}`),
    reportsTo: `${GM.name} (gm-director)`,
    team: agents.map((a) => a.name),
    status: managerStatus(d.manager.id, agents),
    ...logFields(d.manager.id),
  };
  if (d.manager.badges) {
    manager.badges = d.manager.badges.map((label) => ({
      label,
      files: d.manager.ruleFiles,
      ready: d.manager.ruleFiles.every((f) => fileExists(f)),
    }));
  }
  return {
    id: d.id,
    name: d.name,
    color: d.color,
    manager,
    agents,
  };
});

const managersList = departments.map((d) => d.manager);
const managersActive = managersList.some((m) => m.status === 'active');
const managersWaiting = managersList.some((m) => m.status === 'waiting');
const gmStatus = lastLogByAgent[GM.id]
  ? lastLogByAgent[GM.id].status === 'error'
    ? 'error'
    : 'active'
  : managersActive
    ? 'active'
    : managersWaiting
      ? 'waiting'
      : 'idle';

const specialistCount = departments.reduce((n, d) => n + d.agents.length, 0);

const state = {
  version: 2,
  generatedAt: new Date().toISOString(),
  app: {
    name: 'Renk Sıralama / Color Sort Pro',
    appStoreId: '6850831745',
    supportEmail: 'iletisim.colorsortpro@gmail.com',
    supportSite: 'renk-siralama-destekk-6o5k.vercel.app',
    socialHandle: '@renk.sralama.app',
    testflightGroups: ['cinar', 'Team', 'nokta'],
    removeAdsPrice: '99 TL',
    removeAdsStorePrice: '99,99 TL',
    coinPacks: [
      { coins: 250, price: '79,99 TL' },
      { coins: 600, price: '149,99 TL' },
      { coins: 1000, price: '199,99 TL' },
    ],
  },
  dryRun: true,
  externalSending: false,
  // 500 TL yalnızca rezervdir; onaysız kilitli. Aktif/harcanabilir reklam bütçesi 0 TL'dir.
  budget: {
    activeTry: 0,
    reserveTry: 500,
    status: 'onaysız kilitli / rezerv',
    note: '500 TL reklam bütçesi yalnızca rezervdir — onaysız kilitli. Aktif bütçe 0 TL; insan onayı (Selim Bey) olmadan harcanamaz.',
  },
  // Kill-switch: Selim Bey'in tüm otomatik aksiyonları durdurma anahtarı.
  // Bu scriptte yalnızca gösterge olarak yer alır; gerçek dış gönderim zaten kapalıdır.
  killSwitch: {
    owner: `${GM.name} (${GM.id})`,
    armed: false,
    state: 'DRY-RUN',
    externalSending: false,
    note: 'Gerçek dış gönderim (DM/e-posta/API/reklam bütçesi) kapalı; kill-switch açılırsa tüm otomatik yazma ve yayın planları durur.',
  },
  gm: {
    id: GM.id,
    name: GM.name,
    role: GM.role,
    summary: GM.summary,
    file: GM.file,
    fileExists: fileExists(GM.file),
    reportsTo: GM.reportsTo,
    directReports: managersList.map((m) => m.name),
    status: gmStatus,
    ...logFields(GM.id),
  },
  dmSafety: {
    owner: 'Tarık Bey (compliance-manager) & Umut (inbox-router)',
    noDraftOnRisk: ['spam', 'kvkk', 'gizlilik'],
    approvalQueueTopics: ['hata', 'iade', 'odeme', 'is_birligi'],
    externalSending: false,
    requiredDraftFields: dmDraftFields,
  },
  approvals,
  rules: rulesMeta,
  queue: {
    total: targets.total,
    queued: targets.byStatus.queued || 0,
    contacted: targets.byStatus.contacted || 0,
    replied: targets.byStatus.replied || 0,
    skipped: (targets.byStatus.skip || 0) + (targets.byStatus.bounced || 0),
    byStatus: targets.byStatus,
    byPlatform: targets.byPlatform,
    bySegment: targets.bySegment,
    dailyLimit: 25,
  },
  stats: {
    departments: departments.length,
    managers: managersList.length,
    specialists: specialistCount,
    people: specialistCount + managersList.length + 1,
    outreachLogs: outreach.length,
    publishLogs: publish.length,
    simulatedLogs: allLogs.filter((l) => l.simulated).length,
    dryRunLogs: allLogs.filter((l) => l.dry_run !== false).length,
    competitorObservations: observations.length,
    playbookActions: (playbook.actions || []).length,
    playbookProposed: (playbook.actions || []).filter((a) => a.status === 'proposed').length,
    approvalsPending: approvals.pending,
    approvalsPendingUnnotified: approvals.pendingUnnotified,
    rulesReady: Object.values(rulesMeta).filter((r) => r.exists).length,
    rulesTotal: Object.keys(rulesMeta).length,
  },
  departments,
  recentLogs: allLogs.slice(0, 14).map((l) => ({
    ts: l.ts || null,
    agent: l.agent || null,
    action: technical(l),
    note: l.note || '',
    dry_run: l.dry_run !== false,
    simulated: !!l.simulated,
  })),
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(state, null, 2) + '\n');

console.log(`office/state.json (v${state.version}) yazıldı: 1 GM + ${state.stats.managers} müdür + ${state.stats.specialists} uzman = ${state.stats.people} kişi · ${state.stats.departments} departman`);
console.log(`Kill-switch: ${state.killSwitch.state} · sahibi ${state.killSwitch.owner} · dış gönderim: KAPALI`);
console.log(`Kuyruk: ${state.queue.total} hedef · queued ${state.queue.queued} · contacted ${state.queue.contacted} · günlük limit ${state.queue.dailyLimit}`);
console.log(`Kural dosyaları: ${state.stats.rulesReady}/${state.stats.rulesTotal} hazır · Loglar: outreach ${state.stats.outreachLogs} · publish ${state.stats.publishLogs} · dry-run ${state.stats.dryRunLogs} · simüle ${state.stats.simulatedLogs}`);
console.log(`Rakip: ${state.stats.competitorObservations} gözlem · ${state.stats.playbookActions} playbook aksiyonu`);
console.log(`Onay kuyruğu: ${approvals.pending} PENDING (bildirilmemiş: ${approvals.pendingUnnotified}) · APPROVED ${approvals.approved} · REJECTED ${approvals.rejected}`);
console.log('Gerçek dış gönderim: KAPALI (dry-run).');

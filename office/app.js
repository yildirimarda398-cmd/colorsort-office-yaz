// Renk Sıralama — Sanal Ofis (2D) · v2
// 1 GM (Selim Bey) + 6 Müdür + 22 Uzman = 29 kişi, 6 departman.
// office/state.json dosyasını okur (scripts/office-status.mjs üretir), 30 saniyede bir otomatik yeniler.
// "Simüle Et" ve kill-switch yalnızca tarayıcı içinde çalışır; hiçbir ağ isteği / DM / API / e-posta
// / reklam bütçesi gönderimi yapılmaz — gerçek dış gönderim her zaman KAPALIDIR.

(function () {
  'use strict';

  const AUTO_REFRESH_SEC = 30;

  const STATUS_LABEL = {
    active: 'Çalışıyor',
    waiting: 'Onay bekliyor',
    idle: 'Boşta',
    error: 'Hata',
  };

  // state.json okunamazsa (örn. file://) kullanılan gömülü yedek kadro
  const FALLBACK_GM = ['gm-director', 'Selim Bey', 'Genel Müdür (GM)', '300 kişilik hedefin sahibi, onay kapısı ve kill-switch yetkilisi.'];

  const ROSTER = [
    ['data', 'Veri & Analitik', '#3B82F6',
      ['data-manager', 'Metin Bey', 'Veri Müdürü', '300 kişilik hedef listesini, retention sinyallerini ve haftalık raporu yönetir.'],
      [
        ['lead-scout', 'Ece', 'Lead Avcısı', 'Hedef kitle lead\'lerini toplar, 300 kişilik listeyi besler.'],
        ['retention-league-sync', 'Kaan', 'Lig & Retention Senkronu', 'Lig, görev ve giriş serisi sinyallerini raporlar.'],
        ['weekly-reporter', 'Defne', 'Haftalık Rapor Editörü', 'reports/weekly-300.md haftalık raporunu derler.'],
      ]],
    ['outreach', 'Outreach', '#22C55E',
      ['outreach-manager', 'Hakan Bey', 'Outreach Müdürü', 'DM/e-posta taslaklarını onay kuyruğuna hazırlar; dış gönderim kapalı.'],
      [
        ['copywriter', 'Zeynep', 'Outreach Metin Yazarı', 'Segment bazlı DM/e-posta ve TestFlight metinleri yazar.'],
        ['queue-runner', 'Emre', 'Kuyruk Operatörü', 'Günlük batch kuyruğunu dry-run yönetir.'],
        ['follow-up-tracker', 'Buse', 'Takip Takipçisi', 'Yanıt/takip durumunu izler.'],
        ['tester-cohort-manager', 'Mert', 'TestFlight Koort Yöneticisi', 'cinar, Team, nokta gruplarını planlar.'],
      ]],
    ['social', 'Sosyal & Video', '#EC4899',
      ['social-manager', 'Ela Hanım', 'Sosyal & Video Müdürü', 'Reels/TikTok ve reklam üretimini kural dosyalarına göre koordine eder.'],
      [
        ['hook-ugc-variant', 'Arda', 'Hook & UGC Varyantçısı', '3 saniyelik hook ve UGC varyantları üretir (ilk 2 sn kanca).'],
        ['video-producer', 'Kerem', 'Video Yapımcısı', 'Gerçek oyun UI\'sından 9:16 ham klipler çeker.'],
        ['video-editor', 'Sude', 'Video Kurgucu', '10–15 sn klipleri kurgular, renders/ready/ hazırlar.'],
        ['publisher-scheduler', 'Can', 'Yayın Planlayıcısı', '@renk.sralama.app yayın takvimini planlar (kapalı).'],
        ['reel-analytics', 'İrem', 'Reel Analitik', 'Reel metrikleri, kaydetme/paylaşım ve outlier takibi.'],
        ['proof-ugc-curator', 'Elif', 'UGC Kanıt Küratörü', 'İzinli sosyal kanıtları seçer.'],
      ]],
    ['intel', 'Rakip İstihbarat', '#F59E0B',
      ['intel-manager', 'Burak Bey', 'İstihbarat Müdürü', 'Rakip gözlemleri playbook ve strateji yönlendirmesine çevirir.'],
      [
        ['competitor-scout', 'Eren', 'Rakip Gözcüsü', 'Rakip mağaza gözlemlerini raw.jsonl\'a ekler.'],
        ['trend-ad-radar', 'Melis', 'Trend & Reklam Radarı', 'Trend ve reklam sinyallerini tarar.'],
        ['winner-loser-analyst', 'Yiğit', 'Kazanan/Kaybeden Analisti', 'Kazanan/kaybeden ve çarpan (outlier) desenleri çıkarır.'],
        ['strategy-router', 'Ceren', 'Strateji Yönlendiricisi', 'Öncelikli görevleri departmanlara yönlendirir.'],
      ]],
    ['store', 'Mağaza & ASO', '#A855F7',
      ['store-manager', 'Pınar Hanım', 'Mağaza & ASO Müdürü', 'ASO, IAP ve lokalizasyon çalışmalarını yönetir; fiyat tutarlılığını denetler.'],
      [
        ['aso-storefront', 'Tuna', 'ASO & Mağaza Vitrini', 'App Store metin ve görsel uyumunu denetler.'],
        ['iap-paywall', 'Oğuz', 'IAP & Paywall', 'Altın paketleri ve Reklamları Kaldır (99 TL / 99,99 TL) tutarlılığı.'],
        ['localization-qa', 'Naz', 'Lokalizasyon QA', 'TR/EN metin tutarlılığını doğrular.'],
      ]],
    ['compliance', 'QA & Uyum', '#EF4444',
      ['compliance-manager', 'Tarık Bey', 'QA & Uyum Müdürü', 'DM güvenlik kuralları, onay kuyruğu ve KVKK/spam denetimi.'],
      [
        ['qa-compliance', 'Selin', 'QA & Uyum Denetçisi', 'KVKK/reklam/yayın kurallarına uygunluğu denetler.'],
        ['inbox-router', 'Umut', 'Gelen Kutusu Yönlendiricisi', 'Destek e-postasını yönlendirir; riskli taslak üretmez.'],
      ]],
  ];

  const SOCIAL_BADGES = ['İNSTA REKLAM', 'TİKTOK İNSTA REKLAM', 'Algoritma'];

  function buildFallbackState() {
    const departments = ROSTER.map(([id, name, color, mgr, agents]) => {
      const manager = {
        id: mgr[0],
        name: mgr[1],
        role: mgr[2],
        summary: mgr[3],
        file: `.claude/agents/${id}/${mgr[0]}.md`,
        fileExists: true,
        reportsTo: 'Selim Bey (gm-director)',
        team: agents.map((a) => a[1]),
        status: ['outreach', 'social'].includes(id) ? 'waiting' : 'idle',
        lastLog: 'Henüz log yok — görev tanımı hazır, dry-run bekliyor.',
        lastLogTs: null,
        lastAction: null,
        dryRun: true,
      };
      if (id === 'social') {
        manager.badges = SOCIAL_BADGES.map((label) => ({ label, ready: true }));
      }
      return {
        id,
        name,
        color,
        manager,
        agents: agents.map(([aid, aname, role, summary]) => ({
          id: aid,
          name: aname,
          role,
          summary,
          file: `.claude/agents/${id}/${aid}.md`,
          fileExists: true,
          reportsTo: `${mgr[1]} (${mgr[0]})`,
          status: ['outreach', 'social'].includes(id) ? 'waiting' : 'idle',
          lastLog: 'Henüz log yok — görev tanımı hazır, dry-run bekliyor.',
          lastLogTs: null,
          lastAction: null,
          dryRun: true,
        })),
      };
    });
    return {
      version: 2,
      generatedAt: new Date().toISOString(),
      fallback: true,
      dryRun: true,
      externalSending: false,
      killSwitch: {
        owner: 'Selim Bey (gm-director)',
        armed: false,
        state: 'DRY-RUN',
        externalSending: false,
        note: 'Gerçek dış gönderim (DM/e-posta/API/reklam bütçesi) kapalı; kill-switch açılırsa tüm otomatik yazma ve yayın planları durur.',
      },
      gm: {
        id: FALLBACK_GM[0],
        name: FALLBACK_GM[1],
        role: FALLBACK_GM[2],
        summary: FALLBACK_GM[3],
        file: '.claude/agents/gm-director.md',
        fileExists: true,
        reportsTo: 'Arda (kurucu)',
        directReports: departments.map((d) => d.manager.name),
        status: 'idle',
        lastLog: 'Henüz log yok — görev tanımı hazır, dry-run bekliyor.',
        lastLogTs: null,
        lastAction: null,
        dryRun: true,
      },
      dmSafety: {
        requiredDraftFields: ['source_campaign', 'confidence'],
        owner: 'Tarık Bey (compliance-manager) & Umut (inbox-router)',
      },
      approvals: { total: 0, pending: 0, pendingUnnotified: 0, approved: 0, rejected: 0, items: [] },
      queue: { total: 300, queued: 288, contacted: 12, replied: 0, skipped: 0, dailyLimit: 25 },
      stats: {
        departments: 6,
        managers: 6,
        specialists: 22,
        people: 29,
        outreachLogs: 0,
        publishLogs: 0,
        simulatedLogs: 0,
        dryRunLogs: 0,
        competitorObservations: 0,
        playbookActions: 0,
        rulesReady: 3,
        rulesTotal: 3,
      },
      departments,
      recentLogs: [],
    };
  }

  // ---------------------------------------------------------------------------
  // SVG karakter üretici (deterministik varyasyonlar)
  // ---------------------------------------------------------------------------
  const SKIN = ['#F5D0B0', '#EBB68F', '#D99E76', '#F7DCC4', '#C68B62'];
  const HAIR = ['#2B1B12', '#4A2C1A', '#1F2937', '#6B4226', '#0F172A', '#8B5E3C'];

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function shade(hex, amt) {
    const [r, g, b] = hexToRgb(hex);
    const f = (v) => Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt));
    return `rgb(${f(r)},${f(g)},${f(b)})`;
  }
  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // role: 'gm' | 'manager' | 'specialist'
  function agentSvg(person, color, role) {
    const seed = hash(person.id || person.name);
    const skin = SKIN[seed % SKIN.length];
    const hair = HAIR[(seed >> 3) % HAIR.length];
    const hairStyle = (seed >> 6) % 5;
    const glasses = role !== 'gm' && (seed >> 9) % 4 === 0;
    const status = person.status || 'idle';
    const uid = 'g' + (seed % 1000000);
    const isBoss = role === 'gm';
    const isManager = role === 'manager';
    const suit = isBoss ? '#1F2937' : isManager ? shade(color, -0.35) : color;

    let hairPath = '';
    if (hairStyle === 0) {
      hairPath = `<path d="M38 44c-1-17 9-28 22-28s23 11 22 28c-4-9-11-13-22-13s-18 4-22 13z" fill="${hair}"/>`;
    } else if (hairStyle === 1) {
      hairPath = `<path d="M36 46c0-19 10-30 24-30s24 11 24 30l-6-6c-2-9-8-14-18-14s-16 5-18 14z" fill="${hair}"/><path d="M36 46c0 10 3 18 6 22l4-15zM84 46c0 10-3 18-6 22l-4-15z" fill="${hair}"/>`;
    } else if (hairStyle === 2) {
      hairPath = `<path d="M39 42c0-15 9-25 21-25s21 10 21 25c-5-6-12-9-21-9s-16 3-21 9z" fill="${hair}"/><circle cx="60" cy="14" r="8" fill="${hair}"/>`;
    } else if (hairStyle === 3) {
      hairPath = `<path d="M37 48c-2-18 8-31 23-31s25 13 23 31c-2-7-5-11-9-14-4 5-11 8-20 8s-12-2-13-6c-2 4-3 8-4 12z" fill="${hair}"/>`;
    } else {
      hairPath = `<path d="M38 45c0-17 10-28 22-28s22 11 22 28c-3-8-8-12-15-13l-7 7-7-7c-7 1-12 5-15 13z" fill="${hair}"/>`;
    }

    // Müdür/GM için kravat + yaka; GM için altın yaka iğnesi
    const tie = isManager || isBoss
      ? `<path d="M56 81h8l2 6-6 14-6-14z" fill="${isBoss ? '#facc15' : '#0B1020'}"/>`
      : '';
    const lapels = isManager || isBoss
      ? `<path d="M48 79l12 14 12-14-4-3-8 8-8-8z" fill="${shade(suit, 0.15)}"/>`
      : '';
    const gmPin = isBoss ? `<circle cx="72" cy="92" r="3" fill="#facc15"/>` : '';

    return `
<svg viewBox="0 0 120 140" role="img" aria-label="${escapeHtml(person.name)} - ${escapeHtml(person.role)}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${suit}"/>
      <stop offset="1" stop-color="${shade(suit, -0.42)}"/>
    </linearGradient>
  </defs>
  <ellipse cx="60" cy="132" rx="34" ry="6" fill="rgba(0,0,0,0.45)"/>
  <rect x="14" y="104" width="92" height="12" rx="5" fill="#1B2544" stroke="#2C3A66" stroke-width="1.5"/>
  <rect x="22" y="114" width="6" height="16" rx="2" fill="#182140"/>
  <rect x="92" y="114" width="6" height="16" rx="2" fill="#182140"/>
  <rect x="68" y="88" width="30" height="18" rx="3" fill="#0C1326" stroke="#33436F" stroke-width="1.4"/>
  <rect x="71" y="91" width="24" height="12" rx="2" fill="${color}" opacity="0.55"/>
  <rect x="66" y="102" width="34" height="4" rx="2" fill="#243059"/>
  <path d="M36 104c0-16 10-26 24-26s24 10 24 26z" fill="url(#${uid})"/>
  ${lapels}
  ${tie}
  ${gmPin}
  <path d="M36 104c0-9 3-16 8-21l6 5c-3 4-5 9-5 16z" fill="${shade(suit, 0.1)}"/>
  <path d="M84 104c0-9-3-16-8-21l-6 5c3 4 5 9 5 16z" fill="${shade(suit, 0.1)}"/>
  <rect x="55" y="64" width="10" height="12" rx="4" fill="${shade(skin, -0.12)}"/>
  <circle cx="60" cy="46" r="21" fill="${skin}"/>
  <circle cx="39" cy="48" r="4" fill="${shade(skin, -0.08)}"/>
  <circle cx="81" cy="48" r="4" fill="${shade(skin, -0.08)}"/>
  ${hairPath}
  ${isBoss ? `<path d="M44 30l6-10 5 7 5-11 5 11 5-7 6 10z" fill="#facc15" opacity="0.0"/>` : ''}
  <circle cx="52" cy="48" r="2.4" fill="#1F2937"/>
  <circle cx="68" cy="48" r="2.4" fill="#1F2937"/>
  <path d="${isBoss ? 'M53 57c3 2 11 2 14 0' : 'M53 57c2 3 12 3 14 0'}" fill="none" stroke="#8A4B3A" stroke-width="2" stroke-linecap="round"/>
  ${glasses ? `<rect x="44" y="43" width="14" height="10" rx="3" fill="none" stroke="#1F2937" stroke-width="1.6"/><rect x="62" y="43" width="14" height="10" rx="3" fill="none" stroke="#1F2937" stroke-width="1.6"/><line x1="58" y1="47" x2="62" y2="47" stroke="#1F2937" stroke-width="1.6"/>` : ''}
  <circle cx="98" cy="18" r="9" fill="rgba(11,16,32,0.85)" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>
  <circle cx="98" cy="18" r="5" class="status-light status-${status}"/>
</svg>`;
  }

  // ---------------------------------------------------------------------------
  // Durum & render
  // ---------------------------------------------------------------------------
  let state = null;
  let selectedId = null;
  let simulatedCount = 0;
  let killArmed = false;
  let refreshCount = AUTO_REFRESH_SEC;
  let loading = false;

  const $ = (id) => document.getElementById(id);

  function findPerson(id) {
    if (!state) return null;
    if (state.gm && state.gm.id === id) return { person: state.gm, dept: null, kind: 'gm' };
    for (const d of state.departments) {
      if (d.manager && d.manager.id === id) return { person: d.manager, dept: d, kind: 'manager' };
      for (const a of d.agents) {
        if (a.id === id) return { person: a, dept: d, kind: 'specialist' };
      }
    }
    return null;
  }

  function renderGm() {
    const gm = state.gm;
    if (!gm) return;
    $('gm-avatar').innerHTML = agentSvg(gm, '#facc15', 'gm');
    $('gm-name').textContent = gm.name;
    $('gm-role').textContent = gm.role;
    $('gm-summary').textContent = gm.summary;
    $('gm-status-light').className = `status-light status-${gm.status}`;
    $('gm-status-text').textContent = STATUS_LABEL[gm.status] || gm.status;
    const reports = (gm.directReports || []).join(' · ');
    $('gm-meta').innerHTML =
      `<span class="meta-pill">Rapor ettiği: ${escapeHtml(gm.reportsTo || '—')}</span>` +
      `<span class="meta-pill">Doğrudan bağlı: ${escapeHtml(reports || '6 müdür')}</span>` +
      `<span class="meta-pill">Hedef: 300 kişilik kuyruk</span>` +
      `<span class="meta-pill">Dosya: ${escapeHtml(gm.file || '.claude/agents/gm-director.md')}</span>`;

    const ks = state.killSwitch || {};
    const btn = $('btn-killswitch');
    btn.setAttribute('aria-pressed', killArmed ? 'true' : 'false');
    $('ks-text').textContent = killArmed ? 'AÇIK · TÜM OTOMASYON DURDU' : 'KAPALI · DRY-RUN';
    $('ks-note').textContent = killArmed
      ? 'Simülasyon ve tüm otomatik aksiyonlar bu oturumda durduruldu (istemci içi). Dış gönderim zaten kapalı.'
      : ks.note || 'Gerçek dış gönderim kapalı; açılırsa tüm otomatik aksiyonlar durur.';
    $('gm-card').classList.toggle('ks-armed', killArmed);
  }

  function renderStats() {
    const q = state.queue || {};
    const s = state.stats || {};
    $('stat-total').textContent = q.total ?? '—';
    $('stat-queue-sub').textContent = 'dry-run · dış gönderim kapalı';
    $('stat-queued').textContent = q.queued ?? '—';
    $('stat-contacted').textContent = `contacted: ${q.contacted ?? 0} · replied: ${q.replied ?? 0}`;
    $('stat-limit').textContent = q.dailyLimit ?? 25;
    $('stat-agents').textContent = s.people ?? 29;
    $('stat-depts').textContent = `${s.managers ?? 6} müdür + ${s.specialists ?? 22} uzman`;
    $('stat-logs').textContent = (s.outreachLogs ?? 0) + (s.publishLogs ?? 0) + simulatedCount;
    $('stat-sim').textContent = `simüle: ${(s.simulatedLogs ?? 0) + simulatedCount}`;
    $('stat-intel').textContent = `${s.competitorObservations ?? 0} / ${s.playbookActions ?? 0}`;
    $('stat-rules').textContent = `${s.rulesReady ?? 3}/${s.rulesTotal ?? 3}`;
    const ap = state.approvals || {};
    const apPending = ap.pending ?? 0;
    $('stat-approvals').textContent = apPending;
    $('stat-approvals-sub').textContent = `PENDING · bildirilmemiş ${ap.pendingUnnotified ?? 0}`;
    $('approval-chip-count').textContent = String(apPending);
    $('approval-count-badge').textContent = String(apPending);
    $('approval-count-badge').className = 'pending-badge' + (apPending === 0 ? ' zero' : '');
    const gen = state.generatedAt ? new Date(state.generatedAt).toLocaleString('tr-TR') : '—';
    $('generated-at').textContent =
      `Durum: ${gen}${state.fallback ? ' (state.json okunamadı — yerleşik yedek veri)' : ''}` +
      ` · ${state.dryRun === false ? 'APPLY' : 'DRY-RUN'} · dış gönderim: ${state.externalSending || killArmed ? 'KAPALI' : 'KAPALI'}${killArmed ? ' · KILL-SWITCH AÇIK' : ''}`;
  }

  function renderRooms() {
    const grid = $('office-grid');
    grid.innerHTML = '';
    for (const dept of state.departments) {
      const room = document.createElement('section');
      room.className = 'room';
      room.dataset.dept = dept.id;

      const active = dept.agents.filter((a) => a.status === 'active').length;
      const head = document.createElement('div');
      head.className = 'room-head';
      head.innerHTML =
        `<span class="room-dot" style="background:${dept.color};color:${dept.color}"></span>` +
        `<div><div class="room-title">${escapeHtml(dept.name)}</div>` +
        `<div class="room-count">1 müdür + ${dept.agents.length} uzman · ${active} aktif</div></div>`;
      room.appendChild(head);

      // Müdür şeridi (rozet + reports_to bağlantısı)
      const mgr = dept.manager;
      if (mgr) {
        const ms = document.createElement('button');
        ms.type = 'button';
        ms.className = 'manager-strip' + (mgr.id === selectedId ? ' selected' : '');
        ms.dataset.agentId = mgr.id;
        ms.title = `${mgr.name} — ${mgr.role}`;
        ms.innerHTML =
          `<div class="manager-avatar">${agentSvg(mgr, dept.color, 'manager')}</div>` +
          `<div class="manager-info">` +
          `<div><span class="manager-badge">MÜDÜR</span><span class="manager-name">${escapeHtml(mgr.name)}</span></div>` +
          `<div class="manager-role">${escapeHtml(mgr.role)}</div>` +
          `<div class="manager-reports">↳ ${escapeHtml(mgr.reportsTo || 'Selim Bey (gm-director)')}</div>` +
          `</div>`;
        ms.addEventListener('click', () => selectAgent(mgr.id));
        room.appendChild(ms);

        // Ela Hanım: İNSTA REKLAM / TİKTOK İNSTA REKLAM / Algoritma rozetleri
        if (Array.isArray(mgr.badges) && mgr.badges.length) {
          const badges = document.createElement('div');
          badges.className = 'manager-badges';
          badges.innerHTML = mgr.badges
            .map((b) => `<span class="rule-badge${b.ready === false ? ' missing' : ''}" title="${escapeHtml((b.files || []).join(', '))}">${escapeHtml(b.label)}</span>`)
            .join('');
          room.appendChild(badges);
        }
      }

      const wrap = document.createElement('div');
      wrap.className = 'room-agents';
      for (const agent of dept.agents) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'agent' + (agent.id === selectedId ? ' selected' : '');
        btn.dataset.agentId = agent.id;
        btn.title = `${agent.name} — ${agent.role} (${STATUS_LABEL[agent.status] || agent.status})`;
        btn.innerHTML =
          agentSvg(agent, dept.color, 'specialist') +
          `<div class="agent-name">${escapeHtml(agent.name)}</div>` +
          `<div class="agent-role">${escapeHtml(agent.role)}</div>` +
          `<span class="agent-badge"><span class="status-light status-${agent.status}"></span>${STATUS_LABEL[agent.status] || agent.status}</span>`;
        btn.addEventListener('click', () => selectAgent(agent.id));
        wrap.appendChild(btn);
      }
      room.appendChild(wrap);
      grid.appendChild(room);
    }
  }

  function renderLogs() {
    const ul = $('recent-logs');
    const logs = state.recentLogs || [];
    if (!logs.length) {
      ul.innerHTML = '<li class="log-empty">Henüz log kaydı yok.</li>';
      return;
    }
    ul.innerHTML = logs
      .slice(0, 14)
      .map((l) => {
        const meta = [l.ts, l.agent, l.dry_run === false ? 'apply' : 'dry-run', l.simulated ? 'simüle' : null]
          .filter(Boolean)
          .join(' · ');
        return `<li class="${l.simulated ? 'simulated' : ''}"><span class="log-meta">${escapeHtml(meta)}</span>${escapeHtml(l.action || 'log')}${l.note ? ' — ' + escapeHtml(l.note) : ''}</li>`;
      })
      .join('');
  }

  // ---------------------------------------------------------------------------
  // Onay kuyruğu: Onayla / Reddet (localStorage + opsiyonel /api/approvals + JSON dışa aktarma)
  // Dış DM/yayın/reklam bütçesi kilitlerine DOKUNMAZ; yalnızca kuyruk kaydının durumunu değiştirir.
  // ---------------------------------------------------------------------------
  const APPROVER = 'Arda';
  const APPROVALS_LS_KEY = 'colorsort_approvals_v1';
  let baseQueue = null; // data/approvals_queue.json tam kopyası (varsa)
  let apiAvailable = null;

  function getOverrides() {
    try {
      const raw = localStorage.getItem(APPROVALS_LS_KEY);
      const obj = raw ? JSON.parse(raw) : {};
      return obj && typeof obj === 'object' ? obj : {};
    } catch {
      return {};
    }
  }
  function setOverrides(obj) {
    try {
      localStorage.setItem(APPROVALS_LS_KEY, JSON.stringify(obj));
    } catch {
      /* localStorage kapalıysa sessizce devam */
    }
  }
  function saveOverride(update) {
    const o = getOverrides();
    o[update.id] = update;
    setOverrides(o);
  }

  // localStorage'daki kararları state.approvals.items üzerine uygula ve sayıları yeniden hesapla
  function applyApprovalsState() {
    if (!state) return;
    state.approvals = state.approvals || { total: 0, pending: 0, pendingUnnotified: 0, approved: 0, rejected: 0, items: [] };
    const ap = state.approvals;
    const items = (ap.items || []).map((i) => ({ ...i, status: i.status || 'PENDING' }));
    const ov = getOverrides();
    for (const it of items) {
      const u = ov[it.id];
      if (u && (u.status === 'APPROVED' || u.status === 'REJECTED')) {
        it.status = u.status;
        it.approved_by = u.approved_by || APPROVER;
        it.approved_at = u.approved_at || null;
      }
    }
    ap.items = items;
    if (items.length) {
      ap.pending = items.filter((i) => i.status === 'PENDING').length;
      ap.approved = items.filter((i) => i.status === 'APPROVED').length;
      ap.rejected = items.filter((i) => i.status === 'REJECTED').length;
      ap.pendingUnnotified = items.filter((i) => i.status === 'PENDING' && i.notified === false).length;
    }
    state.stats = state.stats || {};
    state.stats.approvalsPending = ap.pending;
    state.stats.approvalsPendingUnnotified = ap.pendingUnnotified;
  }

  function renderApprovals() {
    const ul = $('approval-list');
    const ap = state.approvals || {};
    const items = ap.items || [];
    if (!items.length) {
      ul.innerHTML = '<li class="log-empty">Bekleyen onay yok — kuyruk temiz.</li>';
      return;
    }
    const statusBadge = (i) => {
      if (i.status === 'APPROVED') {
        const who = [i.approved_by || APPROVER, i.approved_at ? new Date(i.approved_at).toLocaleString('tr-TR') : null].filter(Boolean).join(' · ');
        return `<span class="ap-status-badge ap-approved" title="${escapeHtml(who)}">✅ ONAYLANDI${i.approved_by ? ' · ' + escapeHtml(i.approved_by) : ''}</span>`;
      }
      if (i.status === 'REJECTED') {
        const who = [i.approved_by || APPROVER, i.approved_at ? new Date(i.approved_at).toLocaleString('tr-TR') : null].filter(Boolean).join(' · ');
        return `<span class="ap-status-badge ap-rejected" title="${escapeHtml(who)}">⛔ REDDEDİLDİ${i.approved_by ? ' · ' + escapeHtml(i.approved_by) : ''}</span>`;
      }
      return (
        `<span class="ap-status-badge ap-pending">⏳ PENDING</span>` +
        `<span class="ap-btns">` +
        `<button class="btn-approve" type="button" data-decision="APPROVED" data-id="${escapeHtml(i.id)}">✓ Onayla</button>` +
        `<button class="btn-reject" type="button" data-decision="REJECTED" data-id="${escapeHtml(i.id)}">✕ Reddet</button>` +
        `</span>`
      );
    };
    ul.innerHTML = items
      .slice()
      .reverse()
      .map((i) => {
        const meta = [i.id, i.confidence != null ? `conf ${i.confidence}` : null, i.source_campaign, i.notified ? 'bildirildi' : 'bildirilmedi']
          .filter(Boolean)
          .join(' · ');
        const cls = i.status === 'APPROVED' ? 'approved' : i.status === 'REJECTED' ? 'rejected' : 'pending';
        return (
          `<li class="ap-item ${cls}">` +
          `<span class="ap-meta">${escapeHtml(meta)}</span>` +
          `<span class="ap-summary"><span class="ap-cat">${escapeHtml(i.category || 'genel')}</span>${escapeHtml(i.summary || '')}</span>` +
          `<div class="ap-btns-row" style="display:flex;justify-content:flex-end">${statusBadge(i)}</div>` +
          `</li>`
        );
      })
      .join('');
    ul.querySelectorAll('button[data-decision]').forEach((btn) => {
      btn.addEventListener('click', () => handleDecision(btn.dataset.id, btn.dataset.decision));
    });
  }

  function setApprovalStatus(text, kind) {
    const el = $('approval-status');
    if (!el) return;
    el.textContent = text;
    el.className = 'approval-status' + (kind ? ' ' + kind : '');
  }

  function handleDecision(id, status) {
    if (status !== 'APPROVED' && status !== 'REJECTED') return;
    const ap = state.approvals || {};
    const item = (ap.items || []).find((i) => i.id === id);
    if (!item || item.status !== 'PENDING') return;
    // Sadece kuyruk durumu değişir; dış DM/yayın/reklam bütçesi kilitleri aynen korunur.
    const update = {
      id,
      status,
      approved_by: APPROVER,
      approved_at: new Date().toISOString(),
    };
    item.status = status;
    item.approved_by = update.approved_by;
    item.approved_at = update.approved_at;
    saveOverride(update);
    applyApprovalsState();

    const logMsg = status === 'APPROVED' ? `Onay kuyruğu: ${id} → APPROVED (${APPROVER})` : `Onay kuyruğu: ${id} → REJECTED (${APPROVER})`;
    state.recentLogs = [
      {
        ts: update.approved_at,
        agent: 'gm-director',
        action: status === 'APPROVED' ? 'approval_approved' : 'approval_rejected',
        note: `${logMsg} — dış DM/yayın/bütçe kilitleri değişmedi (0 TL, kapalı).`,
        dry_run: true,
        simulated: false,
      },
      ...(state.recentLogs || []),
    ].slice(0, 30);
    renderAll();

    setApprovalStatus(`${id}: ${status} olarak kaydedildi (localStorage). GitHub'a yazmak için JSON'u indir/kopyala veya /api/approvals bağla.`, 'warn');

    // Opsiyonel Vercel serverless endpoint: POST /api/approvals → GitHub API ile data/approvals_queue.json commit'ler
    if (apiAvailable !== false && location.protocol.startsWith('http')) {
      fetch('/api/approvals', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(update),
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (res.ok && data && data.ok) {
            apiAvailable = true;
            setApprovalStatus(`${id}: ${status} — GitHub'a da işlendi (${data.commit ? 'commit ' + String(data.commit).slice(0, 7) : 'API OK'}).`, 'ok');
          } else if (res.status === 404 || res.status === 405 || (data && data.error === 'not_configured')) {
            apiAvailable = false;
            setApprovalStatus(`${id}: ${status} yerel kaydedildi (localStorage). API bağlı değil — "approvals_queue.json İndir" ile dosyayı güncelleyip commit'le.`, 'warn');
          } else {
            setApprovalStatus(`${id}: ${status} yerel kaydedildi; API yanıtı: ${(data && data.error) || res.status}. JSON'u indir/kopyala.`, 'warn');
          }
        })
        .catch(() => {
          apiAvailable = false;
          setApprovalStatus(`${id}: ${status} yerel kaydedildi (localStorage). API erişilemedi — JSON'u indir/kopyala.`, 'warn');
        });
    }
  }

  async function loadBaseQueue() {
    try {
      const res = await fetch('../data/approvals_queue.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const j = await res.json();
      baseQueue = Array.isArray(j) ? { version: 1, items: j } : j;
      if (!Array.isArray(baseQueue.items)) baseQueue.items = [];
    } catch {
      baseQueue = null;
    }
  }

  function buildExportQueueJson() {
    const ov = getOverrides();
    const base = baseQueue
      ? { version: baseQueue.version || 1, items: (baseQueue.items || []).map((i) => ({ ...i })) }
      : { version: 1, items: ((state && state.approvals && state.approvals.items) || []).map((i) => ({ ...i })) };
    const seen = new Set();
    for (const it of base.items) {
      seen.add(it.id);
      const u = ov[it.id];
      if (u && (u.status === 'APPROVED' || u.status === 'REJECTED')) {
        it.status = u.status;
        it.approved_by = u.approved_by || APPROVER;
        it.approved_at = u.approved_at || null;
      }
    }
    for (const [id, u] of Object.entries(ov)) {
      if (seen.has(id)) continue;
      base.items.push({ id, status: u.status, approved_by: u.approved_by || APPROVER, approved_at: u.approved_at || null, source: 'local-override' });
    }
    base.updated_at = new Date().toISOString();
    base.note = base.note || 'Onay kuyruğu — dış DM/yayın/reklam bütçesi KAPALI. Yalnızca Selim Bey (gm-director) onaylar; onay dış gönderim yetkisi vermez.';
    return JSON.stringify(base, null, 2) + '\n';
  }

  async function copyExportJson() {
    const text = buildExportQueueJson();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('clipboard yok');
      }
      setApprovalStatus('approvals_queue.json içeriği panoya kopyalandı — data/approvals_queue.json olarak commit edilebilir.', 'ok');
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        setApprovalStatus('approvals_queue.json içeriği panoya kopyalandı.', 'ok');
      } catch {
        setApprovalStatus('Panoya kopyalanamadı — "approvals_queue.json İndir" butonunu kullan.', 'err');
      }
    }
  }

  function downloadExportJson() {
    const text = buildExportQueueJson();
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'approvals_queue.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setApprovalStatus('approvals_queue.json indirildi — data/approvals_queue.json üzerine yazıp commit edebilirsin.', 'ok');
  }

  function renderDmRules() {
    const dm = state.dmSafety || {};
    const fields = (dm.requiredDraftFields || ['source_campaign', 'confidence']).map((f) => `<code>${escapeHtml(f)}</code>`).join(' + ');
    $('dm-rules').innerHTML =
      `<li>Spam / KVKK / gizlilik riski varsa <strong>taslak üretilmez</strong>.</li>` +
      `<li>Hata, iade, ödeme veya iş birliği DM'leri <strong>onay kuyruğuna</strong> alınır; dış gönderim <strong>kapalı</strong>.</li>` +
      `<li>Taslaklarda ${fields} zorunlu.</li>` +
      `<li>Sahip: ${escapeHtml(dm.owner || 'Tarık Bey (compliance-manager) & Umut (inbox-router)')}</li>`;
  }

  function renderPanel() {
    const panel = $('agent-panel');
    if (!selectedId) {
      panel.innerHTML =
        '<h2>Çalışan Seç</h2><p class="empty">Bir departmandaki çalışana veya müdüre tıklayınca görev özeti, rapor bağlantısı ve son log burada açılır.</p>';
      return;
    }
    const found = findPerson(selectedId);
    if (!found) {
      selectedId = null;
      return renderPanel();
    }
    const { person, dept, kind } = found;
    const color = kind === 'gm' ? '#facc15' : dept.color;
    const roleKind = kind === 'gm' ? 'gm' : kind === 'manager' ? 'manager' : 'specialist';
    const deptName = kind === 'gm' ? 'Genel Müdürlük' : dept.name;
    const badgesHtml =
      Array.isArray(person.badges) && person.badges.length
        ? `<div class="detail-row"><div class="detail-label">Bağlı Kural Dosyaları</div><div class="detail-badges">` +
          person.badges
            .map((b) => `<span class="rule-badge${b.ready === false ? ' missing' : ''}" title="${escapeHtml((b.files || []).join(', '))}">${escapeHtml(b.label)}${b.ready === false ? ' (eksik)' : ''}</span>`)
            .join('') +
          `</div><div class="detail-text">${escapeHtml((person.badges[0] && person.badges[0].files ? person.badges[0].files : []).join(' · '))}</div></div>`
        : '';
    const teamHtml = Array.isArray(person.team) && person.team.length
      ? `<div class="detail-row"><div class="detail-label">Ekip</div><div class="detail-text">${escapeHtml(person.team.join(', '))}</div></div>`
      : '';
    const reportsHtml = kind === 'specialist' && dept.manager
      ? `<div class="detail-row"><div class="detail-label">Müdürü</div><div class="detail-text">${escapeHtml(dept.manager.name)} — ${escapeHtml(dept.manager.role)}</div></div>`
      : '';
    panel.innerHTML =
      `<h2>${kind === 'gm' ? 'Genel Müdür' : kind === 'manager' ? 'Müdür' : 'Çalışan'}</h2>` +
      `<div class="agent-detail-head">${agentSvg(person, color, roleKind)}` +
      `<div><div class="agent-detail-name">${escapeHtml(person.name)}</div>` +
      `<div class="agent-detail-role">${escapeHtml(person.role)}</div>` +
      `<div class="agent-detail-dept">${escapeHtml(deptName)} · <span class="status-light status-${person.status}" style="display:inline-block"></span> ${STATUS_LABEL[person.status] || person.status}</div></div></div>` +
      `<div class="detail-row"><div class="detail-label">Görev Özeti</div><div class="detail-text">${escapeHtml(person.summary)}</div></div>` +
      `<div class="detail-row"><div class="detail-label">Rapor Ettiği (reports_to)</div><div class="detail-text">${escapeHtml(person.reportsTo || (kind === 'gm' ? 'Arda (kurucu)' : 'Selim Bey (gm-director)'))}</div></div>` +
      reportsHtml +
      teamHtml +
      badgesHtml +
      `<div class="detail-row"><div class="detail-label">Son Log</div><div class="detail-log">${escapeHtml(person.lastLog || 'Henüz log yok.')}</div></div>` +
      `<div class="detail-row"><div class="detail-label">Ajan Dosyası</div><div class="detail-file">${escapeHtml(person.file || '—')}${person.fileExists === false ? ' (bulunamadı)' : ''}</div></div>` +
      `<div class="detail-row"><div class="detail-label">Mod</div><div class="detail-text">${person.dryRun === false ? 'Onaylı plan kaydı' : 'Dry-run (varsayılan) — dış gönderim kapalı'}</div></div>`;
  }

  function renderAll() {
    renderGm();
    renderStats();
    renderRooms();
    renderLogs();
    renderApprovals();
    renderDmRules();
    renderPanel();
  }

  function selectAgent(id) {
    selectedId = id;
    renderRooms();
    renderPanel();
  }

  // ---------------------------------------------------------------------------
  // Simüle Et — yalnızca istemci tarafı, dış gönderim yok
  // ---------------------------------------------------------------------------
  function simulate() {
    if (!state || loading) return;
    if (killArmed) {
      // Kill-switch açıkken hiçbir otomatik aksiyon çalışmaz; yalnızca bilgi notu düşülür
      state.recentLogs.unshift({
        ts: new Date().toISOString(),
        agent: 'gm-director',
        action: 'kill_switch_blocked',
        note: 'Kill-switch açık — simülasyon ve otomatik aksiyonlar durduruldu (istemci içi).',
        dry_run: true,
        simulated: true,
      });
      renderAll();
      return;
    }

    const everyone = [];
    for (const d of state.departments) {
      everyone.push({ p: d.manager, color: d.color, kind: 'manager' });
      for (const a of d.agents) everyone.push({ p: a, color: d.color, kind: 'specialist' });
    }
    if (state.gm) everyone.push({ p: state.gm, color: '#facc15', kind: 'gm' });

    const picks = new Set();
    const n = 2 + Math.floor(Math.random() * 3);
    while (picks.size < Math.min(n, everyone.length)) {
      picks.add(Math.floor(Math.random() * everyone.length));
    }
    const now = new Date().toISOString();
    const actions = [
      ['draft_updated', 'taslak güncellendi (simülasyon)'],
      ['queue_checked', 'kuyruk kontrol edildi (simülasyon)'],
      ['analysis_note', 'analiz notu eklendi (simülasyon)'],
      ['schedule_planned', 'yayın planı önizlendi (simülasyon)'],
      ['rule_checked', 'kural uyumu kontrol edildi (simülasyon)'],
    ];
    const statusCycle = { active: 'waiting', waiting: 'active', idle: 'active', error: 'idle' };

    picks.forEach((idx) => {
      const { p } = everyone[idx];
      p.status = statusCycle[p.status] || 'active';
      const [action, note] = actions[Math.floor(Math.random() * actions.length)];
      p.lastLog = `${now} · ${action} — ${note} (dry-run, simüle)`;
      p.lastLogTs = now;
      p.lastAction = action;
      p.dryRun = true;
      simulatedCount++;
      state.recentLogs.unshift({
        ts: now,
        agent: p.id,
        action,
        note: `${note} — gerçek gönderim yapılmadı`,
        dry_run: true,
        simulated: true,
      });
    });
    state.recentLogs = state.recentLogs.slice(0, 30);

    // Müdür / GM durumlarını ekipten türet
    for (const d of state.departments) {
      if (!d.manager) continue;
      const sts = d.agents.map((a) => a.status);
      if (sts.includes('error')) d.manager.status = 'error';
      else if (sts.includes('active')) d.manager.status = 'active';
      else if (sts.includes('waiting')) d.manager.status = 'waiting';
      else d.manager.status = 'idle';
    }
    if (state.gm) {
      const ms = state.departments.map((d) => d.manager && d.manager.status);
      state.gm.status = ms.includes('active') ? 'active' : ms.includes('waiting') ? 'waiting' : 'idle';
    }

    // Kuyrukta simüle ilerleme (toplam 300 korunur)
    const q = state.queue;
    if (q && q.queued > 0) {
      const moved = Math.min(q.queued, 1 + Math.floor(Math.random() * 3));
      q.queued -= moved;
      q.contacted = (q.contacted || 0) + moved;
    }
    renderAll();
  }

  function toggleKillSwitch() {
    killArmed = !killArmed;
    renderGm();
    renderStats();
  }

  async function loadState(manual) {
    if (loading) return;
    loading = true;
    if (manual) $('btn-refresh').disabled = true;
    try {
      const res = await fetch('state.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      state = await res.json();
    } catch {
      if (!state) state = buildFallbackState();
      else state.fallback = true;
    }
    if (manual) simulatedCount = 0;
    refreshCount = AUTO_REFRESH_SEC;
    applyApprovalsState();
    if (selectedId && !findPerson(selectedId)) selectedId = null;
    loading = false;
    if (manual) $('btn-refresh').disabled = false;
    renderAll();
  }

  function tickRefresh() {
    if (document.hidden || loading) return;
    refreshCount--;
    if (refreshCount <= 0) {
      loadState(false);
    } else {
      $('refresh-count').textContent = String(refreshCount);
    }
  }

  $('btn-simulate').addEventListener('click', simulate);
  $('btn-refresh').addEventListener('click', () => loadState(true));
  $('btn-killswitch').addEventListener('click', toggleKillSwitch);
  $('btn-approvals-copy').addEventListener('click', copyExportJson);
  $('btn-approvals-download').addEventListener('click', downloadExportJson);
  $('gm-card').addEventListener('click', (e) => {
    if (e.target.closest('#killswitch')) return;
    if (state && state.gm) selectAgent(state.gm.id);
  });

  setInterval(tickRefresh, 1000);
  loadBaseQueue().then(() => loadState(true));
})();

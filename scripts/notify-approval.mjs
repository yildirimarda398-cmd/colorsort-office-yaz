#!/usr/bin/env node
// Onay kuyruğu bildirimi — data/approvals_queue.json içindeki status === "PENDING" ve
// notified === false kayıtlar için kısa özet gönderir.
//
// Kanallar (öncelik sırası):
//   1) TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID → Telegram sendMessage
//   2) DISCORD_WEBHOOK_URL → Discord webhook
//   3) Hiçbiri yoksa → konsola yazar + reports/approval-notifications.log dosyasına ekler (hata vermeden çıkar)
//
// GÜVENLİK: Bu script yalnızca "onay bekliyor" bildirimi gönderir; dış DM/e-posta/yayın/reklam
// bütçesi harcaması YAPMAZ. Bildirim gönderilen kayıtlar notified:true olur.
//
// Kullanım:
//   node scripts/notify-approval.mjs            → yeni PENDING kayıtları bildirir
//   node scripts/notify-approval.mjs --has-new  → yeni PENDING varsa exit 0, yoksa exit 1 (değişiklik yapmaz)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (...parts) => path.join(ROOT, ...parts);
const QUEUE_FILE = P('data', 'approvals_queue.json');
const LOG_FILE = P('reports', 'approval-notifications.log');
const STATE_FILE = P('office', 'state.json');

const argv = process.argv.slice(2);
const hasNewOnly = argv.includes('--has-new');

function readQueue() {
  if (!fs.existsSync(QUEUE_FILE)) return { version: 1, items: [] };
  try {
    const j = JSON.parse(fs.readFileSync(QUEUE_FILE, 'utf8'));
    if (Array.isArray(j)) return { version: 1, items: j };
    if (!Array.isArray(j.items)) j.items = [];
    return j;
  } catch (err) {
    console.error(`UYARI: approvals_queue.json okunamadı (${err.message}) — boş kuyruk kabul edildi.`);
    return { version: 1, items: [] };
  }
}

function writeQueue(q) {
  q.updated_at = new Date().toISOString();
  fs.writeFileSync(QUEUE_FILE, JSON.stringify(q, null, 2) + '\n');
}

// office/state.json içindeki approvals özetini kuyruktan yeniden hesapla (varsa)
function syncStateApprovals(q) {
  if (!fs.existsSync(STATE_FILE)) return;
  try {
    const state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    const pending = q.items.filter((i) => i.status === 'PENDING');
    state.approvals = {
      total: q.items.length,
      pending: pending.length,
      pendingUnnotified: pending.filter((i) => i.notified === false).length,
      approved: q.items.filter((i) => i.status === 'APPROVED').length,
      rejected: q.items.filter((i) => i.status === 'REJECTED').length,
      queueFile: 'data/approvals_queue.json',
      items: pending.slice(-10).map((i) => ({
        id: i.id,
        category: i.category,
        summary: i.summary,
        confidence: i.confidence,
        source_campaign: i.source_campaign,
        created_at: i.created_at,
        notified: !!i.notified,
      })),
    };
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n');
  } catch {
    /* state güncellemesi başarısız olsa da bildirim akışı devam eder */
  }
}

const queue = readQueue();
const pending = queue.items.filter((i) => i.status === 'PENDING' && i.notified === false);

if (hasNewOnly) {
  console.log(`Yeni PENDING kayıt: ${pending.length}`);
  process.exit(pending.length > 0 ? 0 : 1);
}

if (!pending.length) {
  console.log('Yeni PENDING onay kaydı yok — bildirim gönderilmedi.');
  process.exit(0);
}

const lines = pending.slice(0, 10).map(
  (i, idx) =>
    `${idx + 1}) [${i.id}] (${i.category || 'genel'}) ${i.summary}\n   confidence: ${i.confidence ?? '-'} · source_campaign: ${i.source_campaign || '-'}`
);
const message =
  `🔔 Renk Sıralama — Onay Kuyruğu: ${pending.length} yeni PENDING kayıt\n` +
  lines.join('\n') +
  (pending.length > 10 ? `\n… ve ${pending.length - 10} kayıt daha` : '') +
  `\n\nDış DM/yayın/reklam bütçesi KAPALI (0 TL). Onay: Selim Bey (gm-director).`;

const token = process.env.TELEGRAM_BOT_TOKEN;
const chatId = process.env.TELEGRAM_CHAT_ID;
const discord = process.env.DISCORD_WEBHOOK_URL;
const ts = new Date().toISOString();

async function trySend(channel, fn) {
  try {
    const ok = await fn();
    if (!ok) throw new Error('kanal yanıtı başarısız');
    return channel;
  } catch (err) {
    console.warn(`UYARI: ${channel} bildirimi gönderilemedi: ${err && err.message ? err.message : err}`);
    return null;
  }
}

function logFallback(via, reason) {
  const entry = `[${ts}] channel=${via} reason=${reason} pending=${pending.length}\n${message.split('\n').map((l) => '  ' + l).join('\n')}\n`;
  fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
  fs.appendFileSync(LOG_FILE, entry);
  console.log(entry);
}

let sentVia = null;
if (token && chatId) {
  sentVia = await trySend('telegram', async () => {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: message, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(10000),
    });
    return res.ok;
  });
}
if (!sentVia && discord) {
  sentVia = await trySend('discord', async () => {
    const res = await fetch(discord, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ content: message.slice(0, 1900) }),
      signal: AbortSignal.timeout(10000),
    });
    return res.ok;
  });
}

if (sentVia) {
  for (const it of pending) {
    it.notified = true;
    it.notified_at = ts;
    it.notified_via = sentVia;
  }
  writeQueue(queue);
  fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
  fs.appendFileSync(LOG_FILE, `[${ts}] channel=${sentVia} pending=${pending.length} ids=${pending.map((i) => i.id).join(',')} — GÖNDERİLDİ\n`);
  console.log(`Bildirim gönderildi (${sentVia}) — ${pending.length} kayıt notified=true yapıldı.`);
} else {
  // Token yok ya da gönderim başarısız: hata vermeden log'a yaz. Log'a düşen kayıtlar
  // tekrar tekrar log spam'i yapmaması için notified_via=log ile işaretlenir.
  logFallback('log', token || discord ? 'gönderim başarısız' : 'token yok');
  for (const it of pending) {
    it.notified = true;
    it.notified_at = ts;
    it.notified_via = 'log';
  }
  writeQueue(queue);
  console.log('Not: bildirim kanalı yok/başarısız — kayıtlar reports/approval-notifications.log dosyasına yazıldı.');
}

syncStateApprovals(queue);
console.log('Dış DM/yayın/reklam bütçesi: KAPALI (0 TL).');

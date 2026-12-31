#!/usr/bin/env node
// Tek bir Instagram Reels yayını — YALNIZCA açık onay bayrağı/komutu ile çalışır.
//
// GÜVENLİK:
//   - Varsayılan davranış yayın YAPMAZ; `--confirm-approval` yoksa hiçbir API çağrısı yapılmaz.
//   - Onay kaydı data/approvals_queue.json içinde APPROVED olmalıdır (`--approval-id`).
//   - Video kaynağı dışarıdan erişilebilir HTTPS MP4 URL olmalıdır.
//   - Bu script hiçbir zaman cron/zamanlayıcıdan çağrılmaz; yalnızca manuel dispatch/komut içindir.
//
// Akış (Instagram Graph API):
//   1) POST /{ig-user-id}/media            (media_type=REELS, video_url, caption)
//   2) GET  /{creation-id}?fields=status_code  → FINISHED olana kadar bekle
//   3) POST /{ig-user-id}/media_publish    (creation_id)
//
// Gerekli env anahtarları (değerler asla loglanmaz):
//   INSTAGRAM_BUSINESS_ACCOUNT_ID · INSTAGRAM_GRAPH_ACCESS_TOKEN
// Opsiyonel: INSTAGRAM_GRAPH_API_VERSION (varsayılan v21.0)
//
// Kullanım:
//   node scripts/publish-reels.mjs --dry-run --approval-id APR-... --video-url https://cdn.example.com/reel.mp4 --caption "..."
//   node scripts/publish-reels.mjs --confirm-approval --approval-id APR-... --video-url https://cdn.example.com/reel.mp4 --caption "..."

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (...parts) => path.join(ROOT, ...parts);
const QUEUE_FILE = P('data', 'approvals_queue.json');
const DEFAULT_GRAPH_VERSION = 'v21.0';
const GRAPH_BASE = 'https://graph.facebook.com';
const CAPTION_MAX = 2200;

/** Video kaynağı: https protokolü + yol sonu .mp4 (query string serbest). */
export function isHttpsMp4Url(value) {
  try {
    const u = new URL(String(value || '').trim());
    return u.protocol === 'https:' && /\.mp4$/i.test(u.pathname);
  } catch {
    return false;
  }
}

export function parseArgs(argv = []) {
  const args = {
    dryRun: false,
    confirmApproval: false,
    videoUrl: '',
    caption: '',
    approvalId: '',
    timeoutSec: 600,
    pollSec: 10,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => (i + 1 < argv.length ? argv[++i] : '');
    if (a === '--confirm-approval') args.confirmApproval = true;
    else if (a === '--dry-run') args.dryRun = true;
    else if (a === '--video-url') args.videoUrl = next();
    else if (a === '--caption') args.caption = next();
    else if (a === '--approval-id') args.approvalId = next();
    else if (a === '--timeout-sec') args.timeoutSec = Number(next()) || 600;
    else if (a === '--poll-sec') args.pollSec = Number(next()) || 10;
  }
  return args;
}

export function readApproval(approvalId, queueFile = QUEUE_FILE) {
  if (!approvalId) return null;
  try {
    const j = JSON.parse(fs.readFileSync(queueFile, 'utf8'));
    const items = Array.isArray(j) ? j : j.items || [];
    return items.find((i) => i.id === approvalId) || null;
  } catch {
    return null;
  }
}

/** Yayın isteğini doğrular; hata listesi boşsa istek güvenli/onaylıdır. */
export function validatePublishRequest(args, queueFile = QUEUE_FILE) {
  const errors = [];
  if (!args.confirmApproval) {
    errors.push('Açık onay bayrağı yok: --confirm-approval zorunlu (varsayılan dry-run).');
  }
  if (!args.approvalId) {
    errors.push('--approval-id zorunlu.');
  } else {
    const item = readApproval(args.approvalId, queueFile);
    if (!item) errors.push(`Onay kaydı bulunamadı: ${args.approvalId}`);
    else if (item.status !== 'APPROVED') {
      errors.push(`Onay kaydı APPROVED değil (status=${item.status || 'bilinmiyor'}): ${args.approvalId}`);
    }
  }
  if (!isHttpsMp4Url(args.videoUrl)) {
    errors.push('--video-url dışarıdan erişilebilir HTTPS .mp4 URL olmalı.');
  }
  const caption = String(args.caption || '').trim();
  if (!caption) errors.push('--caption zorunlu.');
  if (caption.length > CAPTION_MAX) errors.push(`caption ${CAPTION_MAX} karakteri aşamaz.`);
  return errors;
}

export function getConfig(env = process.env) {
  return {
    igUserId: (env.INSTAGRAM_BUSINESS_ACCOUNT_ID || '').trim(),
    accessToken: (env.INSTAGRAM_GRAPH_ACCESS_TOKEN || '').trim(),
    apiVersion: (env.INSTAGRAM_GRAPH_API_VERSION || DEFAULT_GRAPH_VERSION).trim(),
  };
}

function missingConfig(cfg) {
  const missing = [];
  if (!cfg.igUserId) missing.push('INSTAGRAM_BUSINESS_ACCOUNT_ID');
  if (!cfg.accessToken) missing.push('INSTAGRAM_GRAPH_ACCESS_TOKEN');
  return missing;
}

function redact(text, token) {
  let out = String(text ?? '');
  if (token) out = out.split(token).join('***');
  return out;
}

async function readError(res, token) {
  let detail = `HTTP ${res.status}`;
  try {
    const body = await res.json();
    if (body?.error?.message) detail += ` — ${redact(body.error.message, token)}`;
  } catch {
    /* yanıt JSON değilse yalnızca HTTP kodu */
  }
  return detail;
}

/** 1) Reels media container oluşturur ve creation_id döndürür. */
export async function createReelContainer(
  { igUserId, accessToken, apiVersion, videoUrl, caption },
  fetchImpl = fetch
) {
  const url = `${GRAPH_BASE}/${apiVersion}/${igUserId}/media`;
  const body = new URLSearchParams({
    media_type: 'REELS',
    video_url: videoUrl,
    caption,
    access_token: accessToken,
  });
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`media container oluşturulamadı: ${await readError(res, accessToken)}`);
  const json = await res.json();
  if (!json?.id) throw new Error('media container yanıtında creation_id yok.');
  return json.id;
}

/** 2) Container status_code FINISHED olana kadar bekler; ERROR/EXPIRED'da durur. */
export async function waitForContainerFinished(
  creationId,
  { accessToken, apiVersion, timeoutSec = 600, pollSec = 10 },
  { fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => Date.now() } = {}
) {
  const deadline = now() + timeoutSec * 1000;
  const url =
    `${GRAPH_BASE}/${apiVersion}/${creationId}` +
    `?fields=status_code,status&access_token=${encodeURIComponent(accessToken)}`;
  for (;;) {
    const res = await fetchImpl(url, { method: 'GET', signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`container durumu okunamadı: ${await readError(res, accessToken)}`);
    const json = await res.json();
    const code = json?.status_code;
    if (code === 'FINISHED') return json;
    if (code === 'ERROR' || code === 'EXPIRED') {
      throw new Error(`container ${code}: ${redact(json?.status || '', accessToken)}`);
    }
    if (now() >= deadline) throw new Error(`container FINISHED olmadı (son durum: ${code || 'bilinmiyor'}).`);
    await sleep(pollSec * 1000);
  }
}

/** 3) Hazır container'ı tek seferde publish eder ve IG media ID döndürür. */
export async function publishContainer(
  { igUserId, accessToken, apiVersion, creationId },
  fetchImpl = fetch
) {
  const url = `${GRAPH_BASE}/${apiVersion}/${igUserId}/media_publish`;
  const body = new URLSearchParams({
    creation_id: creationId,
    access_token: accessToken,
  });
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`media_publish başarısız: ${await readError(res, accessToken)}`);
  const json = await res.json();
  if (!json?.id) throw new Error('media_publish yanıtında media ID yok.');
  return json.id;
}

/** Tam akış: create -> poll FINISHED -> publish. Tek Reels yayınlar. */
export async function publishSingleReel(args, env = process.env, deps = {}) {
  const errors = validatePublishRequest(args);
  if (errors.length) throw new Error(errors.join(' | '));
  const cfg = getConfig(env);
  const missing = missingConfig(cfg);
  if (missing.length) throw new Error(`Eksik env anahtarları: ${missing.join(', ')}`);

  const creationId = await createReelContainer(
    { ...cfg, videoUrl: args.videoUrl, caption: args.caption },
    deps.fetchImpl
  );
  await waitForContainerFinished(creationId, { ...cfg, timeoutSec: args.timeoutSec, pollSec: args.pollSec }, deps);
  const mediaId = await publishContainer({ ...cfg, creationId }, deps.fetchImpl);
  return { creationId, mediaId };
}

export async function runCli(argv = process.argv.slice(2), env = process.env) {
  const args = parseArgs(argv);

  if (args.dryRun) {
    // Önizleme: API çağrısı yapılmaz. Onay durumu ve URL/caption doğrulanır.
    const errors = validatePublishRequest({ ...args, confirmApproval: true });
    const approval = readApproval(args.approvalId);
    console.log('=== Reels yayını önizleme (DRY-RUN — API çağrısı yok) ===');
    console.log(`Onay kaydı: ${args.approvalId || '-'} → ${approval ? approval.status : 'bulunamadı'}`);
    console.log(`Video URL: ${args.videoUrl || '-'}`);
    console.log(`Caption uzunluğu: ${String(args.caption || '').trim().length}`);
    if (errors.length) {
      for (const e of errors) console.error(`HATA: ${e}`);
      return 1;
    }
    console.log('Doğrulama OK. Yayınlamak için --confirm-approval ile tekrar çalıştırın.');
    return 0;
  }

  if (!args.confirmApproval) {
    console.error('HATA: Açık onay bayrağı yok. Yayın yapılmadı.');
    console.error('Kullanım: --confirm-approval --approval-id <APPROVED-ID> --video-url <https://...mp4> --caption "<metin>"');
    return 1;
  }

  try {
    const { creationId, mediaId } = await publishSingleReel(args, env);
    console.log(`Reels yayınlandı — creation_id=${creationId} · media_id=${mediaId}`);
    return 0;
  } catch (err) {
    console.error(`HATA: ${redact(err?.message || err, getConfig(env).accessToken)}`);
    return 1;
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  runCli().then((code) => {
    process.exitCode = code;
  });
}

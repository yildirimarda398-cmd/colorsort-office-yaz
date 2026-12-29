// Vercel serverless: onay kuyruğu kararını GitHub API ile data/approvals_queue.json dosyasına işler.
// POST /api/approvals  body: { id, status: "APPROVED" | "REJECTED", approved_by, approved_at }
//
// GÜVENLİK:
//  - Yalnızca data/approvals_queue.json içindeki ilgili kaydın status / approved_by / approved_at
//    alanlarını günceller. Dış DM, yayın/paylaşım veya reklam bütçesi ile ilgili HİÇBİR ŞEY yapmaz.
//  - GITHUB_TOKEN (contents:write) yoksa 501 { error: "not_configured" } döner; istemci localStorage
//    + indir/kopyala moduna düşer.
//  - Gerekli ortam değişkenleri: GITHUB_TOKEN (zorunlu), GITHUB_REPO (varsayılan: yildirimarda398-cmd/colorsort-office-yaz),
//    GITHUB_BRANCH (varsayılan: main).

const OWNER_REPO_DEFAULT = 'yildirimarda398-cmd/colorsort-office-yaz';
const FILE_PATH = 'data/approvals_queue.json';

function send(res, code, body) {
  res.statusCode = code;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

// CommonJS export (package.json "type":"module" olmadığı için Vercel Node runtime ile uyumlu)
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method_not_allowed' });

  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO || OWNER_REPO_DEFAULT;
  const branch = process.env.GITHUB_BRANCH || 'main';
  if (!token) return send(res, 501, { ok: false, error: 'not_configured', message: 'GITHUB_TOKEN tanımlı değil — istemci yerel moda düşer.' });

  let body;
  try {
    body = await readBody(req);
  } catch {
    return send(res, 400, { ok: false, error: 'invalid_json' });
  }

  const { id, status } = body || {};
  if (!id || typeof id !== 'string') return send(res, 400, { ok: false, error: 'invalid_id' });
  if (status !== 'APPROVED' && status !== 'REJECTED') return send(res, 400, { ok: false, error: 'invalid_status' });

  const approved_by = typeof body.approved_by === 'string' && body.approved_by.trim() ? body.approved_by.trim().slice(0, 40) : 'Arda';
  const approved_at = typeof body.approved_at === 'string' && !Number.isNaN(Date.parse(body.approved_at)) ? body.approved_at : new Date().toISOString();

  const api = `https://api.github.com/repos/${repo}/contents/${FILE_PATH}`;
  const headers = {
    authorization: `Bearer ${token}`,
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
    'user-agent': 'colorsort-office-approvals/1.0',
  };

  try {
    // 1) Mevcut dosyayı oku (sha + içerik)
    const getRes = await fetch(`${api}?ref=${encodeURIComponent(branch)}`, { headers });
    if (!getRes.ok) return send(res, 502, { ok: false, error: 'github_get_failed', status: getRes.status });
    const cur = await getRes.json();
    const text = Buffer.from(cur.content, 'base64').toString('utf8');
    const queue = JSON.parse(text);
    const list = Array.isArray(queue) ? queue : Array.isArray(queue.items) ? queue.items : null;
    if (!list) return send(res, 500, { ok: false, error: 'queue_format_invalid' });
    const item = list.find((i) => i && i.id === id);
    if (!item) return send(res, 404, { ok: false, error: 'item_not_found' });
    if (item.status !== 'PENDING') return send(res, 409, { ok: false, error: 'already_decided', status: item.status });

    // 2) Yalnızca izin verilen alanları güncelle
    item.status = status;
    item.approved_by = approved_by;
    item.approved_at = approved_at;
    if (!Array.isArray(queue)) queue.updated_at = new Date().toISOString();

    const newContent = Buffer.from(JSON.stringify(queue, null, 2) + '\n', 'utf8').toString('base64');
    const putRes = await fetch(api, {
      method: 'PUT',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({
        message: `chore(approvals): ${id} → ${status} (${approved_by})`,
        content: newContent,
        sha: cur.sha,
        branch,
      }),
    });
    if (!putRes.ok) {
      const err = await putRes.json().catch(() => ({}));
      return send(res, 502, { ok: false, error: 'github_put_failed', detail: err.message || putRes.status });
    }
    const putJson = await putRes.json();
    return send(res, 200, { ok: true, id, status, approved_by, approved_at, commit: putJson.commit && putJson.commit.sha });
  } catch (err) {
    return send(res, 500, { ok: false, error: 'internal_error', detail: String(err && err.message ? err.message : err) });
  }
}

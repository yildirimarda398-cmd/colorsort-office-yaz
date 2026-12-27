// Headless Chrome driver (no npm deps: built-in WebSocket + http).
// Usage:
//   node render.mjs probe <variant>                 -> init check + console errors
//   node render.mjs stills <variant> 0.4,1.2,...    -> ../stills/<variant>_<t>.png
//   node render.mjs frames <variant> [from] [to]    -> ../frames/<variant>/f_#####.png (frame indices)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const here = path.dirname(fileURLToPath(import.meta.url));
const [mode, variant = 'landscape', a1, a2] = process.argv.slice(2);
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const fp = path.join(here, u === '/' ? 'index.html' : u);
  if (!fp.startsWith(here) || !fs.existsSync(fp)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(fp).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const dbgPort = 9400 + Math.floor(Math.random() * 400);
const profile = path.join(os.tmpdir(), `brag-chrome-${process.pid}`);
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${dbgPort}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', '--mute-audio',
  '--window-size=1920,1080', '--force-device-scale-factor=1', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getTarget() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${dbgPort}/json/list`);
      const list = await r.json();
      const page = list.find((x) => x.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(150);
  }
  throw new Error('chrome devtools not reachable');
}

const wsUrl = await getTarget();
const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let msgId = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value || a.description).join(' '));
};
const send = (method, params = {}) => new Promise((res) => { const id = ++msgId; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
  return r.result?.result?.value;
};

await send('Page.enable');
await send('Runtime.enable');
const url = `http://127.0.0.1:${port}/index.html?v=${variant}`;
await send('Page.navigate', { url });
let ready = false;
for (let i = 0; i < 150; i++) {
  await sleep(120);
  const s = await evaluate('window.READY === true ? "ready" : (window.INIT_ERROR || "")').catch(() => '');
  if (s === 'ready') { ready = true; break; }
  if (s) throw new Error('init error: ' + s);
}
if (!ready) throw new Error('page not ready');
const meta = await evaluate('JSON.stringify({variant: TL.variant, duration: TL.duration, fps: TL.fps, w: TL.width, h: TL.height})');
console.log('page ready', meta);

const savePng = (dataUrl, file) => { fs.writeFileSync(file, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64')); };

if (mode === 'probe') {
  const info = await evaluate(`(() => { const out=[]; for (let t=0; t<TL.duration; t+=0.5) { window.renderAt(t); } return 'rendered ' + Math.ceil(TL.duration/0.5) + ' probe frames'; })()`);
  console.log(info);
} else if (mode === 'stills') {
  const dir = path.join(here, '..', 'stills');
  fs.mkdirSync(dir, { recursive: true });
  const bands = a2 === 'bands';
  await evaluate(`window.setDebugBands(${bands ? 'true' : 'false'})`);
  for (const ts of a1.split(',')) {
    const t = parseFloat(ts);
    const data = await evaluate(`window.captureAt(${t})`);
    const f = path.join(dir, `${variant}_${t.toFixed(2)}${bands ? '_bands' : ''}.png`);
    savePng(data, f);
    console.log('still', path.basename(f));
  }
  await evaluate('window.setDebugBands(false)');
} else if (mode === 'frames') {
  const dir = path.join(here, '..', 'frames', variant);
  fs.mkdirSync(dir, { recursive: true });
  const fps = await evaluate('TL.fps'), dur = await evaluate('TL.duration');
  const total = Math.round(fps * dur);
  const from = a1 ? parseInt(a1, 10) : 0, to = a2 ? parseInt(a2, 10) : total - 1;
  const t0 = Date.now();
  for (let i = from; i <= to; i++) {
    const data = await evaluate(`window.captureAt(${i / fps})`);
    savePng(data, path.join(dir, `f_${String(i).padStart(5, '0')}.png`));
    if ((i - from) % 50 === 0) console.log(`frame ${i}/${to} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  }
  console.log(`done ${to - from + 1} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
if (errors.length) console.log('PAGE ERRORS:\n' + errors.slice(0, 12).join('\n'));
ws.close();
chrome.kill();
server.close();
await sleep(300);
try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
process.exit(0);

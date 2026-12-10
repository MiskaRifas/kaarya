import './lib/env.js';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { PUBLIC_DIR } from './lib/paths.js';
import { envInfo } from './lib/env.js';
import { services, findService } from './lib/services.js';
import crypto from 'crypto';
import { readDocument, generate, ask, transcribe, isBusy } from './lib/gemini.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const readBody = req => new Promise((ok, bad) => {
  let n = 0; const c = [];
  req.on('data', d => { n += d.length; if (n > 12e6) { bad(new Error('upload too large')); req.destroy(); } else c.push(d); });
  req.on('end', () => { try { ok(JSON.parse(Buffer.concat(c).toString() || '{}')); } catch (e) { bad(new Error('bad JSON')); } });
  req.on('error', bad);
});

const cache = new Map();   // image hash -> {summary, serviceId}; the image itself is never kept
const fail = (res, e) => isBusy(e.message) && !/API key|PERMISSION/i.test(e.message)
  ? send(res, 503, { error: 'busy', detail: e.message.slice(0, 300) })
  : send(res, 502, { error: 'ai_failed', detail: e.message.slice(0, 300) });

async function api(req, res, p) {
  if (p === '/api/health') return send(res, 200, { ok: true, ...envInfo, keySet: !!process.env.GEMINI_API_KEY });
  if (p === '/api/services') return send(res, 200, services);
  if (p === '/api/test') {
    const t0 = Date.now();
    try { const { text, model } = await generate([{ text: 'Reply with the JSON {"ok":true}' }]); return send(res, 200, { working: true, model, seconds: (Date.now() - t0) / 1000, reply: text }); }
    catch (e) { return send(res, 500, { working: false, error: e.message }); }
  }
  if (p === '/api/explain' && req.method === 'POST') {
    let b; try { b = await readBody(req); } catch (e) { return send(res, 400, { error: 'bad_request', detail: e.message }); }
    const m = /^data:(image\/(?:jpeg|png));base64,(.+)$/.exec(b.image || '');
    if (!m) return send(res, 400, { error: 'bad_image', detail: 'image not received' });
    try {
      const key = crypto.createHash('sha256').update(m[2]).digest('hex');
      const out = cache.get(key) || await readDocument(m[1], m[2]);   // image stays in memory only
      if (out.legible && findService(out.serviceId)) cache.set(key, out);
      if (!out.legible) return send(res, 200, { status: 'unreadable' });
      const service = findService(out.serviceId);
      if (!service) return send(res, 200, { status: 'unsupported' });
      return send(res, 200, { status: 'ok', summary: out.summary, service });
    } catch (e) { console.error('explain failed:', e.message); return fail(res, e); }
  }
  if (p === '/api/ask' && req.method === 'POST') {
    let b; try { b = await readBody(req); } catch (e) { return send(res, 400, { error: 'bad_request', detail: e.message }); }
    if (!String(b.question || '').trim()) return send(res, 400, { error: 'empty' });
    try { return send(res, 200, { answer: await ask(b.question, b.lang) }); }
    catch (e) { console.error('ask failed:', e.message); return fail(res, e); }
  }
  if (p === '/api/transcribe' && req.method === 'POST') {
    let b; try { b = await readBody(req); } catch (e) { return send(res, 400, { error: 'bad_request', detail: e.message }); }
    const m = /^data:audio\/wav;base64,(.+)$/.exec(b.audio || '');
    if (!m) return send(res, 400, { error: 'bad_audio' });
    try { return send(res, 200, { text: await transcribe(m[1], b.lang) }); }
    catch (e) { console.error('transcribe failed:', e.message); return fail(res, e); }
  }
  return send(res, 404, { error: 'not_found' });
}

const server = http.createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.startsWith('/api/')) return await api(req, res, p);
    const f = path.join(PUBLIC_DIR, p === '/' ? 'index.html' : p);
    if (!f.startsWith(PUBLIC_DIR) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  } catch (e) { console.error(e); if (!res.headersSent) send(res, 500, { error: 'server_error', detail: e.message }); }
});
const port = process.env.PORT || 3000;
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `\nPort ${port} is already in use. Close the other server or set PORT=3001 in .env\n` : e); process.exit(1); });
server.listen(port, () => console.log(`\nKaarya running at http://localhost:${port}\n`));

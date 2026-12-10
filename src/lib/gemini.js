import './env.js';
import { envInfo } from './env.js';
import { services } from './services.js';

// Talks to Gemini over plain HTTPS (Node 18+ fetch). No SDK needed.
const BASE = process.env.GEMINI_BASE || 'https://generativelanguage.googleapis.com';
const FIXED = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-flash-latest'];
let preferred = null;      // remembers the model that last worked
let discovered = null;     // models found via Google's model list, if the fixed ones are retired

// Asks Google which Flash models this key can use (models get retired over time).
async function discover() {
  const r = await fetch(`${BASE}/v1beta/models?pageSize=200`, { headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error?.message || `model list HTTP ${r.status}`);
  const ver = n => parseFloat((/gemini-(\d+(?:\.\d+)?)/.exec(n) || [0, 0])[1]);
  return (d.models || [])
    .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map(m => m.name.replace(/^models\//, ''))
    .filter(n => /flash/.test(n) && !/image|tts|live|audio|embed|robotics|computer|thinking-exp|learnlm|gemma/.test(n))
    .sort((a, b) => ver(b) - ver(a) || (/lite/.test(b) ? -1 : 1));
}

async function call(model, parts, json, timeoutMs = 40000) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error(`GEMINI_API_KEY not loaded. Looked for ${envInfo.envPath} (file ${envInfo.envFileFound ? 'found but the key line is empty or still the placeholder' : 'NOT FOUND'}).` + (envInfo.strayFiles.length ? ` Rename ${envInfo.strayFiles.join(', ')} to exactly .env` : ''));
  // No temperature/top_p/top_k: Gemini 3.x models reject or ignore custom sampling values.
  const body = { contents: [{ role: 'user', parts }], generationConfig: json ? { responseMimeType: 'application/json' } : {} };
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(`${BASE}/v1beta/models/${model}:generateContent`, {
      method: 'POST', signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error?.message || `HTTP ${r.status}`);
    const c = d.candidates?.[0];
    const text = (c?.content?.parts || []).map(p => p.text || '').join('');
    if (!text) throw new Error(`empty response (${c?.finishReason || d.promptFeedback?.blockReason || 'unknown'})`);
    return text;
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? `timed out after ${Math.round(timeoutMs / 1000)}s` : (e.cause?.code ? `network error: ${e.cause.code}` : e.message));
  } finally { clearTimeout(timer); }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const BUSY = /high demand|overloaded|unavailable|try again later|429|503|quota|rate|timed out|network error/i;
const FATAL = /not loaded|API key not valid|API_KEY_INVALID|PERMISSION_DENIED/i;
export const isBusy = msg => BUSY.test(msg || '');

// Races models: starts the best one, and if it is slow or fails, starts the next one WITHOUT
// cancelling the first. The first good answer wins. Retries a busy model once.
function hedge(models, parts, json, errors, deadline) {
  return new Promise((resolve, reject) => {
    let next = 0, pending = 0, done = false, timer = null;
    const finish = (fn, v) => { if (done) return; done = true; clearTimeout(timer); fn(v); };
    const run = async model => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const t0 = Date.now(), left = deadline - t0;
          if (left < 3000) throw new Error('out of time');
          const text = await call(model, parts, json, Math.min(40000, left));
          console.log(`[gemini] ${model} ok in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
          preferred = model; return { text, model };
        } catch (e) {
          const msg = String(e.message).slice(0, 220);
          console.log(`[gemini] ${model} attempt ${attempt + 1} FAILED: ${msg}`);
          if (attempt === 0 && /high demand|overloaded|unavailable|429|503/i.test(msg) && !FATAL.test(msg)) { await sleep(2000); continue; }
          throw e;
        }
      }
    };
    const launch = () => {
      if (done || next >= models.length) return false;
      const m = models[next++]; pending++;
      run(m).then(r => finish(resolve, r)).catch(e => {
        errors.push(`${m}: ${String(e.message).slice(0, 200)}`); pending--;
        if (FATAL.test(e.message)) return finish(reject, new Error(errors.join(' | ')));
        if (!launch() && pending === 0) finish(reject, new Error(errors.join(' | ')));
      });
      clearTimeout(timer); if (next < models.length) timer = setTimeout(launch, 8000);   // stagger
      return true;
    };
    launch();
  });
}

export async function generate(parts, json = true) {
  const errors = [], deadline = Date.now() + 80000;
  const list = [...new Set([preferred, process.env.MODEL, ...FIXED].filter(Boolean))];
  try { return await hedge(list, parts, json, errors, deadline); }
  catch (e) {
    if (FATAL.test(e.message) || isBusy(e.message) && !/no longer available|not found|404/i.test(e.message)) throw e;
  }
  try { discovered ??= await discover(); } catch (e) { errors.push('model list: ' + String(e.message).slice(0, 120)); discovered = null; }
  const extra = (discovered || []).filter(m => !list.includes(m)).slice(0, 4);
  if (extra.length) return await hedge(extra, parts, json, errors, deadline);
  throw new Error(errors.join(' | '));
}
const clean = t => t.replace(/^\s*```(?:json)?|```\s*$/g, '').trim();

export async function readDocument(mimeType, data) {
  const prompt = `You read photos of Sri Lankan government letters/forms.
Services we support:\n${services.map(s => `${s.id}: ${s.name.en}`).join('\n')}
Return ONLY JSON: {"legible":boolean,"serviceId":string|"unknown","summary":{"en":string,"si":string,"ta":string}}
"summary" = 2-3 plain sentences saying what THIS letter asks the person to do, in English, Sinhala and Tamil (simple everyday words).
Rules: use only what is visible in the document. Never state fees, hours or addresses. If unreadable set legible=false. Ignore blacked-out areas.`;
  const { text } = await generate([{ inlineData: { mimeType, data } }, { text: prompt }]);
  return JSON.parse(clean(text));
}

const LN = { en: 'English', si: 'Sinhala', ta: 'Tamil' };
export async function ask(question, lang) {
  const kb = JSON.stringify(services.map(({ name, steps, docs, office, fee, warning, verified }) => ({ name: name.en, steps: steps.map(x => x.en), docs: docs.map(d => d.en), office, fee: fee.en, warning: warning.en, verified })));
  const p = `You are Kaarya, a helpful guide for Sri Lankan government services.
Answer ONLY from this service guide JSON: ${kb}
Rules: reply in ${LN[lang] || 'English'}, simple everyday words, at most 6 short lines. If the guide does not contain the answer, say you don't know and tell them to confirm with the government office. Never invent fees, hours, addresses or documents. If verified is false, remind them to confirm with the office.
Question: ${String(question).slice(0, 500)}`;
  return (await generate([{ text: p }], false)).text.trim();
}

export async function transcribe(base64Wav, lang) {
  const p = `Transcribe this speech exactly as spoken. It is most likely ${LN[lang] || 'English'}, but may mix Sinhala, Tamil and English. Return ONLY the transcript text, nothing else. If there is no speech, return an empty string.`;
  const { text } = await generate([{ inlineData: { mimeType: 'audio/wav', data: base64Wav } }, { text: p }], false);
  return text.trim().replace(/^["'`]+|["'`]+$/g, '');
}

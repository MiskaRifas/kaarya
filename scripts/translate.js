// npm run translate: fills missing Sinhala/Tamil in data/services.json using Gemini.
// Output is MACHINE translation: a native speaker must review it before the demo.
import '../src/lib/env.js';
import fs from 'fs';
import { generate } from '../src/lib/gemini.js';
import { DATA_FILE } from '../src/lib/paths.js';
const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')), jobs = [];
(function walk(o) {
  if (Array.isArray(o)) return o.forEach(walk);
  if (o && typeof o === 'object') {
    if (typeof o.en === 'string' && (!o.si || !o.ta)) jobs.push(o);
    Object.values(o).forEach(walk);
  }
})(data);
console.log(jobs.length + ' strings to translate');
for (let i = 0; i < jobs.length; i += 25) {
  const batch = jobs.slice(i, i + 25);
  const p = `Translate each English string into Sinhala (si) and Tamil (ta) for older Sri Lankan citizens: simple everyday words. Keep numbers, form codes and acronyms (NIC, ICAO, D.R.P., DMT) unchanged.
Return ONLY JSON {"si":[...],"ta":[...]} with exactly ${batch.length} items each, same order.
${JSON.stringify(batch.map(o => o.en))}`;
  const { text } = await generate([{ text: p }]);
  const out = JSON.parse(text.replace(/^\s*```(?:json)?|```\s*$/g, '').trim());
  batch.forEach((o, j) => { o.si ||= out.si[j]; o.ta ||= out.ta[j]; o._mt = true; });
  console.log('done', Math.min(i + 25, jobs.length));
}
fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 1));
console.log('Saved. Now get a native speaker to review every line marked _mt:true');

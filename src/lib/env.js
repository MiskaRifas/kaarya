import fs from 'fs';
import { ROOT, ENV_FILE } from './paths.js';
// Tiny .env reader (no packages needed). Loads <project>/.env regardless of where you start the server.
const found = fs.existsSync(ENV_FILE);
if (found) {
  for (const line of fs.readFileSync(ENV_FILE, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !line.trim().startsWith('#') && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
let k = (process.env.GEMINI_API_KEY || '').trim();
if (/your_key|paste_your|xxxx/i.test(k)) k = '';
process.env.GEMINI_API_KEY = k;
const stray = fs.readdirSync(ROOT).filter(f => /^\.?env/i.test(f) && f !== '.env' && f !== '.env.example');
export const envInfo = { envFileFound: found, keySet: !!k, envPath: ENV_FILE, strayFiles: stray };
console.log(`[env] file ${found ? 'FOUND' : 'NOT FOUND'} at ${ENV_FILE} | key ${k ? 'loaded' : 'MISSING'}`);
if (stray.length) console.log('[env] rename these to exactly ".env":', stray.join(', '));

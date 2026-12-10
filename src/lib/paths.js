import path from 'path';
import { fileURLToPath } from 'url';
// Works on Windows, macOS and Linux (no URL.pathname tricks).
const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..', '..');
export const PUBLIC_DIR = path.join(ROOT, 'public');
export const DATA_FILE = path.join(ROOT, 'data', 'services.json');
export const ENV_FILE = path.join(ROOT, '.env');

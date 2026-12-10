import fs from 'fs';
import { DATA_FILE } from './paths.js';

if (!fs.existsSync(DATA_FILE)) {
  console.error('\nMissing file: ' + DATA_FILE + '\nMake sure the data/ folder with services.json is inside the project.\n');
  process.exit(1);
}
// Verified service dataset: the ONLY source of fees, hours, addresses and document lists.
export const services = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
export const findService = id => services.find(s => s.id === id);

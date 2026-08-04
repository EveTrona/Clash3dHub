import { existsSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = join(root, '.env');
const outPath = join(root, 'config.js');

function parseEnv(content) {
  const result = {};

  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex === -1) continue;

    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    result[key] = value;
  }

  return result;
}

let apiBase = '';

if (existsSync(envPath)) {
  const env = parseEnv(readFileSync(envPath, 'utf8'));
  apiBase = (env.API_BASE || '').trim();
}

const output = `// Auto-generated. Run: npm run config
// Empty API_BASE means same-origin (recommended when Node serves the site).
window.API_BASE = ${JSON.stringify(apiBase)};
`;

writeFileSync(outPath, output, 'utf8');
console.log('Generated config.js with API_BASE =', JSON.stringify(apiBase));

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

if (!existsSync(envPath)) {
  console.error('Missing .env file. Copy .env.example to .env and set FIREBASE_DATABASE_URL.');
  process.exit(1);
}

const env = parseEnv(readFileSync(envPath, 'utf8'));
const databaseUrl = (env.FIREBASE_DATABASE_URL || '').trim();

if (!databaseUrl) {
  console.error('FIREBASE_DATABASE_URL is missing in .env');
  process.exit(1);
}

const output = `// Auto-generated from .env. Run: npm run config
window.FIREBASE_DATABASE_URL = ${JSON.stringify(databaseUrl)};
`;

writeFileSync(outPath, output, 'utf8');
console.log('Generated config.js');

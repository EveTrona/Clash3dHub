#!/usr/bin/env node
require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const fs = require('fs');
const path = require('path');
const { pool } = require('./db');

async function migrate() {
  const dir = path.join(__dirname, 'migrations');
  const files = fs
    .readdirSync(dir)
    .filter((name) => /^\d{3}_.+\.sql$/.test(name) && !name.startsWith('000_'))
    .sort();

  for (const file of files) {
    const sqlPath = path.join(dir, file);
    const sql = fs.readFileSync(sqlPath, 'utf8');
    console.log('Running migration:', sqlPath);
    await pool.query(sql);
  }

  console.log('Migration complete.');
  await pool.end();
}

migrate().catch(async (error) => {
  console.error('Migration failed:', error.message);
  try {
    await pool.end();
  } catch {
    // ignore
  }
  process.exit(1);
});

#!/usr/bin/env node
require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const fs = require('fs');
const path = require('path');
const { pool } = require('./db');

async function migrate() {
  const sqlPath = path.join(__dirname, 'migrations', '001_init.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  console.log('Running migration:', sqlPath);
  await pool.query(sql);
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

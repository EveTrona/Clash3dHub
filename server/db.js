const { Pool } = require('pg');

const connectionString =
  process.env.DATABASE_URL || 'postgresql://clash3d:123@localhost:5432/clash3dhub';

const pool = new Pool({
  connectionString,
  // Local Postgres on Ubuntu often uses peer/scram; SSL off by default.
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

async function query(text, params) {
  return pool.query(text, params);
}

async function getClient() {
  return pool.connect();
}

module.exports = { pool, query, getClient };

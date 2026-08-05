const crypto = require('crypto');
const { query } = require('../db');

function createId(prefix) {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function rowToShot(row) {
  return {
    id: row.id,
    imageUrl: row.image_url,
    fileName: row.file_name,
    author: row.author,
    source: row.source,
    score: row.score,
    createdAt: Number(row.created_at),
  };
}

async function listScreenshots() {
  const result = await query(
    `SELECT id, image_url, file_name, author, source, score, created_at
     FROM screenshots
     ORDER BY created_at DESC`
  );
  return result.rows.map(rowToShot);
}

async function saveScreenshot(entry) {
  const id = String(entry.id || createId('shot'));
  const imageUrl = String(entry.imageUrl || '').trim();
  if (!imageUrl) throw new Error('imageUrl is required.');

  const fileName = String(entry.fileName || `${id}.jpg`).trim();
  const author = String(entry.author || 'Unknown').trim() || 'Unknown';
  const source = String(entry.source || 'unity').trim() || 'unity';
  const score = Number.isFinite(Number(entry.score)) ? Number(entry.score) : 0;
  const createdAt = Number(entry.createdAt) || Date.now();

  await query(
    `INSERT INTO screenshots (id, image_url, file_name, author, source, score, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (id) DO UPDATE SET
       image_url = EXCLUDED.image_url,
       file_name = EXCLUDED.file_name,
       author = EXCLUDED.author,
       source = EXCLUDED.source,
       score = EXCLUDED.score,
       created_at = EXCLUDED.created_at`,
    [id, imageUrl, fileName, author, source, score, createdAt]
  );

  const result = await query(
    `SELECT id, image_url, file_name, author, source, score, created_at
     FROM screenshots WHERE id = $1`,
    [id]
  );
  return rowToShot(result.rows[0]);
}

module.exports = {
  createId,
  rowToShot,
  listScreenshots,
  saveScreenshot,
};

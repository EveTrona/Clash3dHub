const crypto = require('crypto');
const express = require('express');
const { query } = require('../db');

const router = express.Router();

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

router.get('/', async (_req, res) => {
  try {
    const result = await query(
      `SELECT id, image_url, file_name, author, source, score, created_at
       FROM screenshots
       ORDER BY created_at DESC`
    );
    res.json(result.rows.map(rowToShot));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

router.post('/', async (req, res) => {
  try {
    const imageUrl = String(req.body.imageUrl || '').trim();
    if (!imageUrl) return res.status(400).json({ error: 'imageUrl is required.' });

    const id = String(req.body.id || createId('shot'));
    const fileName = String(req.body.fileName || `${id}.jpg`).trim();
    const author = String(req.body.author || 'Unknown').trim() || 'Unknown';
    const source = String(req.body.source || 'unity').trim() || 'unity';
    const score = Number.isFinite(Number(req.body.score)) ? Number(req.body.score) : 0;
    const createdAt = Number(req.body.createdAt) || Date.now();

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
    res.status(201).json(rowToShot(result.rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

module.exports = router;

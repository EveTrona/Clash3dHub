const express = require('express');
const { query } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/:code', async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!code) return res.status(400).json({ error: 'Link code is required.' });

    const result = await query(
      `SELECT link_code, username, updated_at
       FROM player_links
       WHERE link_code = $1`,
      [code]
    );

    if (!result.rows.length) return res.status(404).json({ error: 'Link code not found.' });

    const row = result.rows[0];
    res.json({
      linkCode: row.link_code,
      username: row.username,
      updatedAt: row.updated_at,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

router.put('/:code', requireAuth, async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4,16}$/.test(code)) {
      return res.status(400).json({ error: 'Invalid link code.' });
    }

    await query(
      `INSERT INTO player_links (link_code, username, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (link_code) DO UPDATE SET
         username = EXCLUDED.username,
         updated_at = NOW()`,
      [code, req.user.username]
    );

    res.json({
      linkCode: code,
      username: req.user.username,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

router.delete('/:code', requireAuth, async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    await query('DELETE FROM player_links WHERE link_code = $1 AND username = $2', [
      code,
      req.user.username,
    ]);
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

module.exports = router;

const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const { query } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function validateCredentials(username, password) {
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
    return 'Username must be 3–24 letters, numbers, or underscores.';
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 72) {
    return 'Password must be 6–72 characters.';
  }
  return null;
}

function createToken() {
  return crypto.randomBytes(24).toString('hex');
}

async function createSession(userId) {
  const token = createToken();
  await query('INSERT INTO sessions (token, user_id) VALUES ($1, $2)', [token, userId]);
  return token;
}

router.post('/register', async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const password = req.body.password;
    const error = validateCredentials(username, password);
    if (error) return res.status(400).json({ error });

    const existing = await query(
      'SELECT id FROM users WHERE LOWER(username) = LOWER($1)',
      [username]
    );
    if (existing.rows.length) {
      return res.status(409).json({ error: 'Username already taken.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const inserted = await query(
      `INSERT INTO users (username, password_hash)
       VALUES ($1, $2)
       RETURNING id, username`,
      [username, passwordHash]
    );

    const user = inserted.rows[0];
    const token = await createSession(user.id);
    res.status(201).json({ token, username: user.username });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const password = req.body.password;
    const error = validateCredentials(username, password);
    if (error) return res.status(400).json({ error });

    const result = await query(
      'SELECT id, username, password_hash FROM users WHERE LOWER(username) = LOWER($1)',
      [username]
    );
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const token = await createSession(user.id);
    res.json({ token, username: user.username });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

router.post('/logout', requireAuth, async (req, res) => {
  try {
    await query('DELETE FROM sessions WHERE token = $1', [req.token]);
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  res.json({ username: req.user.username });
});

module.exports = router;

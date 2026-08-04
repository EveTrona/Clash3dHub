const { query } = require('../db');

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  const token = match ? match[1].trim() : '';

  if (!token) {
    return res.status(401).json({ error: 'Not logged in.' });
  }

  try {
    const result = await query(
      `SELECT u.id, u.username
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = $1`,
      [token]
    );

    if (!result.rows.length) {
      return res.status(401).json({ error: 'Not logged in.' });
    }

    req.user = result.rows[0];
    req.token = token;
    next();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
}

async function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  const token = match ? match[1].trim() : '';

  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const result = await query(
      `SELECT u.id, u.username
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = $1`,
      [token]
    );
    req.user = result.rows[0] || null;
    req.token = token;
  } catch {
    req.user = null;
  }
  next();
}

module.exports = { requireAuth, optionalAuth };

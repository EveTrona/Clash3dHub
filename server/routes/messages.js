const crypto = require('crypto');
const express = require('express');
const { query } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const MAX_MESSAGES = 80;

function createId(prefix) {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function rowToMessage(row) {
  return {
    id: row.id,
    username: row.username,
    text: row.text,
    timestamp: row.timestamp instanceof Date ? row.timestamp.toISOString() : row.timestamp,
    attachment: row.attachment || null,
    replies: row.replies || [],
    comments: row.comments || [],
    emojis: row.emojis || [],
  };
}

async function listMessages() {
  const result = await query(
    `SELECT id, username, text, timestamp, attachment, replies, comments, emojis
     FROM messages
     ORDER BY timestamp ASC
     LIMIT $1`,
    [MAX_MESSAGES]
  );
  return result.rows.map(rowToMessage);
}

router.get('/', async (_req, res) => {
  try {
    res.json(await listMessages());
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

router.post('/', requireAuth, async (req, res) => {
  try {
    const text = String(req.body.text || '').trim();
    if (!text) return res.status(400).json({ error: 'Message text is required.' });

    const id = req.body.id || createId('msg');
    const username = req.user.username;
    const timestamp = req.body.timestamp || new Date().toISOString();
    const attachment = req.body.attachment || null;

    await query(
      `INSERT INTO messages (id, username, text, timestamp, attachment, replies, comments, emojis)
       VALUES ($1, $2, $3, $4, $5, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb)`,
      [id, username, text, timestamp, attachment ? JSON.stringify(attachment) : null]
    );

    // Keep only newest MAX_MESSAGES
    await query(
      `DELETE FROM messages
       WHERE id IN (
         SELECT id FROM messages
         ORDER BY timestamp DESC
         OFFSET $1
       )`,
      [MAX_MESSAGES]
    );

    res.status(201).json(await listMessages());
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

router.post('/:id/replies', requireAuth, async (req, res) => {
  try {
    const messageId = req.params.id;
    const text = String(req.body.text || '').trim();
    if (!text) return res.status(400).json({ error: 'Reply text is required.' });

    const existing = await query('SELECT replies FROM messages WHERE id = $1', [messageId]);
    if (!existing.rows.length) return res.status(404).json({ error: 'Message not found.' });

    const replies = Array.isArray(existing.rows[0].replies) ? [...existing.rows[0].replies] : [];
    replies.push({
      id: req.body.id || createId('reply'),
      username: req.user.username,
      text,
      timestamp: req.body.timestamp || new Date().toISOString(),
    });

    await query('UPDATE messages SET replies = $1::jsonb WHERE id = $2', [
      JSON.stringify(replies),
      messageId,
    ]);

    res.json(await listMessages());
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

router.post('/:id/reactions', requireAuth, async (req, res) => {
  try {
    const messageId = req.params.id;
    const emojiLabel = String(req.body.emoji || '').trim();
    if (!emojiLabel) return res.status(400).json({ error: 'Emoji is required.' });

    const existing = await query('SELECT emojis FROM messages WHERE id = $1', [messageId]);
    if (!existing.rows.length) return res.status(404).json({ error: 'Message not found.' });

    const username = req.user.username;
    const emojis = Array.isArray(existing.rows[0].emojis) ? [...existing.rows[0].emojis] : [];
    const index = emojis.findIndex((emoji) => emoji.label === emojiLabel);

    if (index >= 0) {
      const entry = {
        ...emojis[index],
        users: [...(emojis[index].users || [])],
      };
      const userIndex = entry.users.indexOf(username);
      if (userIndex >= 0) {
        entry.users.splice(userIndex, 1);
        entry.count = Math.max(0, (entry.count || 1) - 1);
      } else {
        entry.users.push(username);
        entry.count = (entry.count || 0) + 1;
      }

      if (entry.count <= 0 || entry.users.length === 0) {
        emojis.splice(index, 1);
      } else {
        emojis[index] = entry;
      }
    } else {
      emojis.push({
        id: createId('emoji'),
        label: emojiLabel,
        count: 1,
        users: [username],
      });
    }

    await query('UPDATE messages SET emojis = $1::jsonb WHERE id = $2', [
      JSON.stringify(emojis),
      messageId,
    ]);

    res.json(await listMessages());
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

module.exports = router;

const express = require('express');
const { query } = require('../db');

const router = express.Router();

function rowToPost(row) {
  return {
    id: row.id,
    title: row.title,
    excerpt: row.excerpt,
    content: row.content || [],
    category: row.category,
    author: row.author,
    date: row.date instanceof Date ? row.date.toISOString().slice(0, 10) : String(row.date).slice(0, 10),
    readTime: row.read_time,
    featured: row.featured,
  };
}

router.get('/posts', async (_req, res) => {
  try {
    const result = await query(
      `SELECT id, title, excerpt, content, category, author, date, read_time, featured
       FROM blog_posts
       ORDER BY date DESC, id ASC`
    );
    res.json(result.rows.map(rowToPost));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

router.get('/posts/:id', async (req, res) => {
  try {
    const result = await query(
      `SELECT id, title, excerpt, content, category, author, date, read_time, featured
       FROM blog_posts
       WHERE id = $1`,
      [req.params.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Post not found.' });
    res.json(rowToPost(result.rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

module.exports = router;

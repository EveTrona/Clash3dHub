const express = require('express');
const { listScreenshots, saveScreenshot, createId } = require('../lib/screenshots');

const router = express.Router();

router.get('/', async (_req, res) => {
  try {
    res.json(await listScreenshots());
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

router.post('/', async (req, res) => {
  try {
    const imageUrl = String(req.body.imageUrl || '').trim();
    if (!imageUrl) return res.status(400).json({ error: 'imageUrl is required.' });

    const shot = await saveScreenshot({
      id: req.body.id || createId('shot'),
      imageUrl,
      fileName: req.body.fileName,
      author: req.body.author,
      source: req.body.source,
      score: req.body.score,
      createdAt: req.body.createdAt,
    });

    res.status(201).json(shot);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

module.exports = router;

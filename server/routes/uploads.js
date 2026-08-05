const express = require('express');
const multer = require('multer');
const { uploadImageBuffer, isBlobConfigured } = require('../lib/blob');
const { saveScreenshot, createId } = require('../lib/screenshots');
const { optionalAuth } = require('../middleware/auth');

const router = express.Router();

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_FILE_SIZE = 2 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter(_req, file, cb) {
    if (ALLOWED_MIME.has(file.mimetype)) {
      cb(null, true);
      return;
    }
    cb(new Error('Only JPEG, PNG, WebP, and GIF images are allowed.'));
  },
});

router.get('/status', async (_req, res) => {
  res.json({
    configured: await isBlobConfigured(),
    maxFileSize: MAX_FILE_SIZE,
    allowedTypes: [...ALLOWED_MIME],
  });
});

router.post('/screenshot', optionalAuth, (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Image must be 2 MB or smaller.' });
      }
      return res.status(400).json({ error: err.message || 'Invalid upload.' });
    }
    next();
  });
}, async (req, res) => {
  try {
    if (!(await isBlobConfigured())) {
      return res.status(503).json({
        error: 'Azure Blob Storage is not configured. Set AZURE_STORAGE_CONNECTION_STRING in server/.env.',
      });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Image file is required (field name: file).' });
    }

    const uploaded = await uploadImageBuffer(
      req.file.buffer,
      req.file.mimetype,
      req.file.originalname
    );

    const authorFromBody = String(req.body.author || '').trim();
    const author = authorFromBody || req.user?.username || 'Unknown';
    const score = Number.isFinite(Number(req.body.score)) ? Number(req.body.score) : 0;
    const source = String(req.body.source || 'unity').trim() || 'unity';
    const id = String(req.body.id || createId('shot'));

    const shot = await saveScreenshot({
      id,
      imageUrl: uploaded.imageUrl,
      fileName: req.body.fileName?.trim() || uploaded.fileName,
      author,
      source,
      score,
      createdAt: Number(req.body.createdAt) || Date.now(),
    });

    res.status(201).json(shot);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message || 'Upload failed.' });
  }
});

module.exports = router;

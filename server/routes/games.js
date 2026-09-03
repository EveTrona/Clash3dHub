const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { requireAuth } = require('../middleware/auth');
const {
  GAMES_DIR,
  MAX_FILE_BYTES,
  MAX_GAMES_PER_USER,
  createId,
  isGamesDirWritable,
  resolveStoredFile,
  fileLooksLikeApk,
  removeStoredFile,
  sanitizeDownloadName,
  contentDisposition,
  listGames,
  countGamesByUser,
  getGame,
  getGameRow,
  saveGame,
  incrementDownloads,
  deleteGame,
} = require('../lib/games');

const router = express.Router();

const ALLOWED_MIME = new Set([
  'application/vnd.android.package-archive',
  'application/octet-stream',
  'application/zip',
  'application/java-archive',
  'application/x-zip-compressed',
  'application/x-android-package-archive',
]);

function isApkName(name) {
  return /\.apk$/i.test(String(name || ''));
}

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    fs.mkdir(GAMES_DIR, { recursive: true }, (err) => {
      if (err) cb(err);
      else cb(null, GAMES_DIR);
    });
  },
  filename(_req, _file, cb) {
    cb(null, `${createId()}.apk`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
  fileFilter(_req, file, cb) {
    if (!isApkName(file.originalname)) {
      cb(new Error('Only .apk files are allowed.'));
      return;
    }
    const mime = String(file.mimetype || '').toLowerCase();
    if (mime && !ALLOWED_MIME.has(mime)) {
      cb(new Error('File type is not an Android APK.'));
      return;
    }
    cb(null, true);
  },
});

function cleanupFile(file) {
  if (!file?.filename) return;
  removeStoredFile(file.filename).catch(() => {});
}

function formatBytes(bytes) {
  const size = Number(bytes) || 0;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

router.get('/status', async (_req, res) => {
  res.json({
    configured: await isGamesDirWritable(),
    storage: 'local',
    maxFileSize: MAX_FILE_BYTES,
    maxFileSizeLabel: formatBytes(MAX_FILE_BYTES),
    maxGamesPerUser: MAX_GAMES_PER_USER,
    allowedTypes: ['.apk'],
  });
});

router.get('/', async (_req, res) => {
  try {
    res.json(await listGames());
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

router.get('/:id/download', async (req, res) => {
  try {
    const row = await getGameRow(req.params.id);
    if (!row) {
      return res.status(404).json({ error: 'Game not found.' });
    }

    const absPath = resolveStoredFile(row.stored_name);
    try {
      await fs.promises.access(absPath, fs.constants.R_OK);
    } catch {
      return res.status(404).json({ error: 'APK file is missing on the server disk.' });
    }

    await incrementDownloads(row.id);

    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', contentDisposition(row.file_name));
    res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
    res.sendFile(absPath);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Download failed.' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const game = await getGame(req.params.id);
    if (!game) return res.status(404).json({ error: 'Game not found.' });
    res.json(game);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    if (!(await isGamesDirWritable())) {
      return res.status(503).json({
        error: 'Local upload directory is not writable (uploads/games).',
      });
    }
    const existing = await countGamesByUser(req.user.id);
    if (existing >= MAX_GAMES_PER_USER) {
      return res.status(400).json({
        error: `You can upload at most ${MAX_GAMES_PER_USER} games. Delete an older build first.`,
      });
    }
    next();
  } catch (error) {
    next(error);
  }
}, (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          error: `APK must be ${formatBytes(MAX_FILE_BYTES)} or smaller.`,
        });
      }
      return res.status(400).json({ error: err.message || 'Invalid upload.' });
    }
    next();
  });
}, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'APK file is required (field name: file).' });
    }

    const looksLikeApk = await fileLooksLikeApk(req.file.path);
    if (!looksLikeApk) {
      cleanupFile(req.file);
      return res.status(400).json({ error: 'File is not a valid APK (ZIP) package.' });
    }

    const title = String(req.body.title || '').trim();
    if (title.length < 2 || title.length > 120) {
      cleanupFile(req.file);
      return res.status(400).json({ error: 'Title must be 2–120 characters.' });
    }

    const description = String(req.body.description || '').trim().slice(0, 1000);
    const version = String(req.body.version || '1.0').trim().slice(0, 32) || '1.0';
    const id = path.parse(req.file.filename).name;

    const game = await saveGame({
      id,
      title,
      description,
      version,
      fileName: sanitizeDownloadName(req.file.originalname),
      storedName: req.file.filename,
      fileSize: req.file.size,
      mimeType: 'application/vnd.android.package-archive',
      author: req.user.username,
      userId: req.user.id,
    });

    res.status(201).json(game);
  } catch (error) {
    cleanupFile(req.file);
    console.error(error);
    res.status(500).json({ error: error.message || 'Upload failed.' });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const row = await getGameRow(req.params.id);
    if (!row) return res.status(404).json({ error: 'Game not found.' });
    if (row.user_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own uploads.' });
    }
    await deleteGame(row.id);
    res.json({ ok: true, id: row.id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Delete failed.' });
  }
});

module.exports = router;

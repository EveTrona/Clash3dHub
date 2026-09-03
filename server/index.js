require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const path = require('path');
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const messagesRoutes = require('./routes/messages');
const blogRoutes = require('./routes/blog');
const screenshotsRoutes = require('./routes/screenshots');
const uploadsRoutes = require('./routes/uploads');
const playerLinksRoutes = require('./routes/playerLinks');
const gamesRoutes = require('./routes/games');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = path.join(__dirname, '..');
const UPLOAD_TIMEOUT_MS = Number(process.env.UPLOAD_TIMEOUT_MS) || 10 * 60 * 1000;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'clash3dhub-api' });
});

app.use('/api/auth', authRoutes);
app.use('/api/messages', messagesRoutes);
app.use('/api/blog', blogRoutes);
app.use('/api/screenshots', screenshotsRoutes);
app.use('/api/uploads', uploadsRoutes);
app.use('/api/playerLinks', playerLinksRoutes);
app.use('/api/games', gamesRoutes);

// Local screenshot files (Node disk storage, no Azure)
app.use('/uploads', express.static(path.join(ROOT, 'uploads')));

// Serve static site from repo root (same process works for MVP deploy)
app.use(express.static(ROOT, { index: ['index.html'] }));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Server error.' });
});

const server = app.listen(PORT, HOST, () => {
  console.log(`Clash3D Hub API + static site on http://${HOST}:${PORT}`);
});

server.timeout = UPLOAD_TIMEOUT_MS;
server.headersTimeout = UPLOAD_TIMEOUT_MS + 10_000;
server.requestTimeout = UPLOAD_TIMEOUT_MS + 10_000;

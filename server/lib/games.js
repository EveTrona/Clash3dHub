const fs = require('fs');
const fsp = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const { query } = require('../db');

const GAMES_DIR = path.resolve(__dirname, '..', '..', 'uploads', 'games');

const MAX_FILE_BYTES = Math.max(
  1,
  Number(process.env.GAME_MAX_MB) || 200
) * 1024 * 1024;

const MAX_GAMES_PER_USER = Math.max(
  1,
  Number(process.env.GAME_MAX_PER_USER) || 8
);

function createId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function ensureGamesDir() {
  await fsp.mkdir(GAMES_DIR, { recursive: true });
}

async function isGamesDirWritable() {
  try {
    await ensureGamesDir();
    await fsp.access(GAMES_DIR, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function resolveStoredFile(storedName) {
  const raw = String(storedName || '');
  const base = path.basename(raw);
  if (!base || base !== raw || !/\.apk$/i.test(base)) {
    throw new Error('Invalid stored file name.');
  }
  const absPath = path.resolve(GAMES_DIR, base);
  const root = path.resolve(GAMES_DIR);
  if (absPath !== root && !absPath.startsWith(root + path.sep)) {
    throw new Error('Invalid stored file path.');
  }
  return absPath;
}

function isZipMagic(buffer) {
  if (!buffer || buffer.length < 4) return false;
  return buffer[0] === 0x50 && buffer[1] === 0x4b && (
    (buffer[2] === 0x03 && buffer[3] === 0x04) ||
    (buffer[2] === 0x05 && buffer[3] === 0x06) ||
    (buffer[2] === 0x07 && buffer[3] === 0x08)
  );
}

async function fileLooksLikeApk(absPath) {
  const handle = await fsp.open(absPath, 'r');
  try {
    const header = Buffer.alloc(4);
    const { bytesRead } = await handle.read(header, 0, 4, 0);
    return bytesRead >= 4 && isZipMagic(header);
  } finally {
    await handle.close();
  }
}

async function removeStoredFile(storedName) {
  try {
    await fsp.unlink(resolveStoredFile(storedName));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function sanitizeDownloadName(name) {
  const base = path.basename(String(name || 'game.apk'));
  const cleaned = base.replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_').trim() || 'game.apk';
  return cleaned.toLowerCase().endsWith('.apk') ? cleaned : `${cleaned}.apk`;
}

function contentDisposition(fileName) {
  const safe = sanitizeDownloadName(fileName);
  const ascii = safe.replace(/[^\x20-\x7E]+/g, '_').replace(/["\\]/g, '_') || 'game.apk';
  const encoded = encodeURIComponent(safe).replace(/['()]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

function rowToGame(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    version: row.version,
    fileName: row.file_name,
    fileSize: Number(row.file_size) || 0,
    mimeType: row.mime_type,
    author: row.author,
    userId: row.user_id,
    downloadCount: Number(row.download_count) || 0,
    createdAt: row.created_at,
    downloadUrl: `/api/games/${row.id}/download`,
  };
}

async function listGames() {
  const result = await query(
    `SELECT id, title, description, version, file_name, stored_name, file_size,
            mime_type, author, user_id, download_count, created_at
     FROM games
     ORDER BY created_at DESC`
  );
  return result.rows.map(rowToGame);
}

async function countGamesByUser(userId) {
  const result = await query(
    'SELECT COUNT(*)::int AS count FROM games WHERE user_id = $1',
    [userId]
  );
  return result.rows[0]?.count || 0;
}

async function getGameRow(id) {
  const result = await query(
    `SELECT id, title, description, version, file_name, stored_name, file_size,
            mime_type, author, user_id, download_count, created_at
     FROM games
     WHERE id = $1`,
    [id]
  );
  return result.rows[0] || null;
}

async function getGame(id) {
  const row = await getGameRow(id);
  return row ? rowToGame(row) : null;
}

async function saveGame(entry) {
  await query(
    `INSERT INTO games (
       id, title, description, version, file_name, stored_name, file_size,
       mime_type, author, user_id, download_count, created_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 0, NOW())`,
    [
      entry.id,
      entry.title,
      entry.description,
      entry.version,
      entry.fileName,
      entry.storedName,
      entry.fileSize,
      entry.mimeType,
      entry.author,
      entry.userId,
    ]
  );
  return getGame(entry.id);
}

async function incrementDownloads(id) {
  await query(
    'UPDATE games SET download_count = download_count + 1 WHERE id = $1',
    [id]
  );
}

async function deleteGame(id) {
  const row = await getGameRow(id);
  if (!row) return null;
  await query('DELETE FROM games WHERE id = $1', [id]);
  await removeStoredFile(row.stored_name);
  return rowToGame(row);
}

module.exports = {
  GAMES_DIR,
  MAX_FILE_BYTES,
  MAX_GAMES_PER_USER,
  createId,
  ensureGamesDir,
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
};

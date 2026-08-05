const fs = require('fs');
const fsp = require('fs').promises;
const path = require('path');

const UPLOAD_ROOT = path.join(__dirname, '..', '..', 'uploads', 'screenshots');
const PUBLIC_PREFIX = '/uploads/screenshots';

function extensionForMime(mimeType) {
  switch (mimeType) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/gif':
      return 'gif';
    default:
      return 'bin';
  }
}

function sanitizeBaseName(name) {
  const base = String(name || 'capture')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .slice(0, 80);
  return base || 'capture';
}

async function ensureUploadDir() {
  await fsp.mkdir(UPLOAD_ROOT, { recursive: true });
}

/**
 * 把图片写到 VM 本地磁盘，通过 /uploads/screenshots/... 公开访问。
 * 不依赖 Azure Blob。
 */
async function uploadImageBuffer(buffer, mimeType, originalName) {
  await ensureUploadDir();

  const ext = extensionForMime(mimeType);
  const safeName = sanitizeBaseName(originalName);
  const fileName = `${Date.now()}-${safeName}.${ext}`;
  const absPath = path.join(UPLOAD_ROOT, fileName);

  await fsp.writeFile(absPath, buffer);

  return {
    blobName: fileName,
    fileName: `${safeName}.${ext}`,
    imageUrl: `${PUBLIC_PREFIX}/${fileName}`,
  };
}

async function isBlobConfigured() {
  try {
    await ensureUploadDir();
    await fsp.access(UPLOAD_ROOT, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  uploadImageBuffer,
  isBlobConfigured,
  UPLOAD_ROOT,
  PUBLIC_PREFIX,
};

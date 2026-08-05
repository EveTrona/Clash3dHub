const { BlobServiceClient } = require('@azure/storage-blob');

let containerClientPromise = null;

function getBlobConfig() {
  const connectionString = String(process.env.AZURE_STORAGE_CONNECTION_STRING || '').trim();
  const containerName = String(process.env.AZURE_STORAGE_CONTAINER || 'screenshots').trim();

  if (!connectionString) {
    throw new Error('AZURE_STORAGE_CONNECTION_STRING is not configured in server/.env');
  }
  if (!containerName) {
    throw new Error('AZURE_STORAGE_CONTAINER is not configured in server/.env');
  }

  return { connectionString, containerName };
}

async function getContainerClient() {
  if (!containerClientPromise) {
    containerClientPromise = (async () => {
      const { connectionString, containerName } = getBlobConfig();
      const serviceClient = BlobServiceClient.fromConnectionString(connectionString);
      const containerClient = serviceClient.getContainerClient(containerName);
      await containerClient.createIfNotExists({ access: 'blob' });
      return containerClient;
    })();
  }
  return containerClientPromise;
}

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

async function uploadImageBuffer(buffer, mimeType, originalName) {
  const containerClient = await getContainerClient();
  const ext = extensionForMime(mimeType);
  const safeName = sanitizeBaseName(originalName);
  const blobName = `shots/${Date.now()}-${safeName}.${ext}`;
  const blockBlobClient = containerClient.getBlockBlobClient(blobName);

  await blockBlobClient.uploadData(buffer, {
    blobHTTPHeaders: { blobContentType: mimeType },
  });

  return {
    blobName,
    fileName: `${safeName}.${ext}`,
    imageUrl: blockBlobClient.url,
  };
}

async function isBlobConfigured() {
  try {
    getBlobConfig();
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  uploadImageBuffer,
  isBlobConfigured,
  getBlobConfig,
};

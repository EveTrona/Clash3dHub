# Clash3dHub

Static site + Node API for the Clash3D community hub, blog, and dashboard.
Data lives in **PostgreSQL** on the Azure VM (not Firebase).

## Local / VM setup

1. Install dependencies:

```bash
npm install
```

2. Configure the API database (`server/.env`):

```bash
cp server/.env.example server/.env
# edit DATABASE_URL password if needed
```

3. Generate frontend config:

```bash
cp .env.example .env
npm run config
```

4. Create tables:

```bash
npm run migrate
```

5. Start API + static site:

```bash
npm start
```

Open `http://localhost:3000`.

## Pages

- `index.html` — overview
- `dashboard.html` — community feed and screenshot gallery
- `blog.html` — blog list
- `games.html` — upload and download Android APKs
- `login.html` — register / login

## API

| Method | Path | Notes |
|--------|------|--------|
| POST | `/api/auth/register` | register |
| POST | `/api/auth/login` | login |
| GET | `/api/auth/me` | current user (Bearer token) |
| GET/POST | `/api/messages` | community messages |
| POST | `/api/messages/:id/replies` | reply |
| POST | `/api/messages/:id/reactions` | react |
| GET | `/api/blog/posts` | blog list |
| GET/POST | `/api/screenshots` | screenshot list / metadata-only create |
| POST | `/api/uploads/screenshot` | upload image → Azure Blob + DB |
| GET | `/api/uploads/status` | check Blob configuration |
| GET/PUT | `/api/playerLinks/:code` | Unity link code |
| GET | `/api/games` | list published APKs |
| GET | `/api/games/status` | local disk + size limits |
| POST | `/api/games` | upload APK (login required, multipart `file`) |
| GET | `/api/games/:id/download` | download APK |
| DELETE | `/api/games/:id` | delete own APK (login required) |

## Azure Blob screenshot uploads

1. Azure Portal → **Storage account** → **Access keys** → copy connection string  
2. Add to `server/.env`:

```env
AZURE_STORAGE_CONNECTION_STRING=DefaultEndpointsProtocol=https;AccountName=...
AZURE_STORAGE_CONTAINER=screenshots
```

3. Restart: `sudo systemctl restart clash3dhub`

The API auto-creates the container with **blob public read** (OK for demos).

### Unity upload (multipart)

```http
POST /api/uploads/screenshot
Content-Type: multipart/form-data

file: (image)
author: NovaStrike
score: 1280
source: unity
```

### Web upload

Log in on Dashboard → screenshot section → **Upload a screenshot** (files go to Blob).

### Unity author link (unchanged)

1. User logs in on the website → Dashboard shows 6-character link code  
2. Unity: `GET /api/playerLinks/{code}` → save `username` as `author`  
3. Unity uploads via `POST /api/uploads/screenshot` with `author` field

## Deploy on Azure VM (short)

```bash
# on VM
cd /var/www/clash3dhub   # or your clone path
npm install
cp server/.env.example server/.env
# set DATABASE_URL and AZURE_STORAGE_CONNECTION_STRING
npm run migrate
npm start
# or: pm2 start server/index.js --name clash3dhub
```

Open firewall / NSG ports **80** (and later **443**). For production, put Nginx in front and proxy `/api` to port 3000.

## Game APK uploads (VM disk)

APKs are stored on the VM at `uploads/games/` and metadata in PostgreSQL. Nothing is sent to Azure Blob, so a small VM works as long as it has disk space.

On the VM after pulling this change:

```bash
npm run migrate
sudo systemctl restart clash3dhub   # or: pm2 restart clash3dhub
```

Optional `server/.env` limits:

```env
GAME_MAX_MB=200
GAME_MAX_PER_USER=8
UPLOAD_TIMEOUT_MS=600000
HOST=0.0.0.0
```

If Nginx proxies the Node process, raise the body size and timeouts or large APKs will fail with 413:

```nginx
client_max_body_size 200m;
proxy_read_timeout 600s;
proxy_send_timeout 600s;
proxy_request_buffering off;
```

Make sure the service user can write the folder:

```bash
mkdir -p uploads/games
sudo chown -R "$USER":"$USER" uploads
```

### Web flow

1. Log in → **Games** → fill title / version / APK → Upload  
2. Anyone can click **Download APK** (Android may ask to allow installs from the browser)

### API upload (multipart)

```http
POST /api/games
Authorization: Bearer <token>
Content-Type: multipart/form-data

file: (apk)
title: Clash3D Arena
version: 1.0
description: Weekly build
```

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
| GET/POST | `/api/screenshots` | screenshots (Unity posts here) |
| GET/PUT | `/api/playerLinks/:code` | Unity link code |

## Unity screenshot author

1. User logs in on the website.
2. Site writes `/api/playerLinks/{code}` with the username.
3. Dashboard shows the 6-character link code.
4. Unity reads the code, stores `author`, and POSTs to `/api/screenshots`.

Example Unity payload:

```json
{
  "imageUrl": "https://example.com/capture.jpg",
  "fileName": "match-042.jpg",
  "author": "NovaStrike",
  "score": 1280,
  "source": "unity",
  "createdAt": 1710000000000
}
```

## Deploy on Azure VM (short)

```bash
# on VM
cd /var/www/clash3dhub   # or your clone path
npm install
cp server/.env.example server/.env
# set DATABASE_URL
npm run migrate
npm start
# or: pm2 start server/index.js --name clash3dhub
```

Open firewall / NSG ports **80** (and later **443**). For production, put Nginx in front and proxy `/api` to port 3000.

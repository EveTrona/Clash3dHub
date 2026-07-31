# Clash3dHub

Static site for the Clash3D community hub, blog, and dashboard.

## Setup

1. Copy the environment template:

```bash
cp .env.example .env
```

2. Set your Firebase Realtime Database URL in `.env`:

```env
FIREBASE_DATABASE_URL=https://your-project-default-rtdb.firebaseio.com
```

3. Generate the runtime config file:

```bash
npm run config
```

4. Seed Firebase with demo blog posts and community messages:

```bash
npm run seed
```

Use `npm run seed:force` to overwrite existing Firebase data.

This creates `config.js`, which is loaded by the HTML pages. Do not commit `.env` or `config.js`.

## Pages

- `index.html` — overview
- `dashboard.html` — community feed and match screenshot gallery
- `blog.html` — blog list with sort and category filters

## Firebase paths

- Community messages: `/community/messages.json`
- Match screenshots: `/community/screenshots.json`
- Blog posts: `/blog/posts.json`

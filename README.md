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
- Accounts: `/accounts/{username}.json`
- Unity player links: `/community/playerLinks/{code}.json`

## Unity screenshot author

The web login and Unity run separately. The website cannot read Unity state directly, and Unity cannot read browser `localStorage`. They connect through Firebase:

1. User logs in on the website.
2. The site writes a 6-character link code to `/community/playerLinks/{code}` with the logged-in username.
3. On `dashboard.html`, the screenshot section shows that link code when logged in.
4. Unity reads the link code once, stores the username locally, and includes `author` when uploading screenshots.

Example Unity upload payload:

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

Example Unity lookup:

```csharp
// GET {databaseUrl}/community/playerLinks/{linkCode}.json
// -> { "username": "NovaStrike", "linkCode": "ABC123", "updatedAt": "..." }
```

When uploading, write to `/community/screenshots/{shotId}.json` and include the `author` field from the linked username.

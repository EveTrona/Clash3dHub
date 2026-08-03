(() => {
  const SESSION_KEY = 'clash3d-auth-session';
  const LINK_CODE_KEY = 'clash3d-player-link-code';
  const ACCOUNTS_PATH = 'accounts';
  const PLAYER_LINKS_PATH = 'community/playerLinks';

  function getDatabaseUrl() {
    return String(window.FIREBASE_DATABASE_URL || '').trim().replace(/\/$/, '');
  }

  function accountUrl(username) {
    const base = getDatabaseUrl();
    if (!base) return '';
    const key = encodeURIComponent(String(username).trim().toLowerCase());
    return `${base}/${ACCOUNTS_PATH}/${key}.json`;
  }

  function playerLinkUrl(linkCode) {
    const base = getDatabaseUrl();
    if (!base || !linkCode) return '';
    return `${base}/${PLAYER_LINKS_PATH}/${encodeURIComponent(linkCode)}.json`;
  }

  function createLinkCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i += 1) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return code;
  }

  function getOrCreateLinkCode() {
    try {
      const existing = localStorage.getItem(LINK_CODE_KEY);
      if (existing) return existing;
      const code = createLinkCode();
      localStorage.setItem(LINK_CODE_KEY, code);
      return code;
    } catch {
      return createLinkCode();
    }
  }

  function readSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed?.username) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function writeSession(username) {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ username, loggedInAt: new Date().toISOString() })
    );
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }

  function validateCredentials(username, password, confirmPassword) {
    const trimmed = String(username || '').trim();
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(trimmed)) {
      return 'Username must be 3–24 letters, numbers, or underscores.';
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 72) {
      return 'Password must be 6–72 characters.';
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      return 'Passwords do not match.';
    }
    return null;
  }

  async function hashPassword(password) {
    const bytes = new TextEncoder().encode(password);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function firebaseRulesHint(status) {
    if (status !== 401 && status !== 403) return '';
    return ' Update Firebase Realtime Database rules to allow read/write on /accounts.';
  }

  async function fetchAccount(username) {
    const url = accountUrl(username);
    if (!url) throw new Error('Firebase is not configured. Run npm run config after setting .env.');

    const response = await fetch(url);
    if (response.status === 404) return null;
    if (!response.ok) {
      throw new Error(`Firebase denied access (${response.status}).${firebaseRulesHint(response.status)}`);
    }
    return response.json();
  }

  async function saveAccount(username, passwordHash) {
    const url = accountUrl(username);
    if (!url) throw new Error('Firebase is not configured. Run npm run config after setting .env.');

    const payload = {
      username,
      passwordHash,
      createdAt: new Date().toISOString(),
    };

    const response = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`Firebase denied save (${response.status}).${firebaseRulesHint(response.status)}`);
    }
    return payload;
  }

  async function syncPlayerLink() {
    const username = readSession()?.username;
    if (!username) return null;

    const linkCode = getOrCreateLinkCode();
    const url = playerLinkUrl(linkCode);
    if (!url) return null;

    const payload = {
      username,
      linkCode,
      updatedAt: new Date().toISOString(),
    };

    const response = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      console.warn('Unable to sync Unity player link:', response.status);
      return null;
    }

    return payload;
  }

  async function clearPlayerLink() {
    const linkCode = getOrCreateLinkCode();
    const url = playerLinkUrl(linkCode);
    if (!url) return;

    try {
      await fetch(url, { method: 'DELETE' });
    } catch {
      // Ignore cleanup errors on logout.
    }
  }

  const AuthAPI = {
    getUsername() {
      return readSession()?.username || '';
    },

    getPlayerLinkCode() {
      if (!readSession()?.username) return '';
      return getOrCreateLinkCode();
    },

    isLoggedIn() {
      return Boolean(readSession()?.username);
    },

    validateCredentials,
    syncPlayerLink,

    async register(username, password) {
      const trimmed = String(username).trim();
      const existing = await fetchAccount(trimmed);
      if (existing) throw new Error('Username already taken.');

      const passwordHash = await hashPassword(password);
      await saveAccount(trimmed, passwordHash);
      writeSession(trimmed);
      await syncPlayerLink();
      document.dispatchEvent(new CustomEvent('clash3d-auth-ready'));
      return { username: trimmed };
    },

    async login(username, password) {
      const trimmed = String(username).trim();
      const account = await fetchAccount(trimmed);
      if (!account?.passwordHash) throw new Error('Invalid username or password.');

      const passwordHash = await hashPassword(password);
      if (passwordHash !== account.passwordHash) {
        throw new Error('Invalid username or password.');
      }

      const displayName = account.username || trimmed;
      writeSession(displayName);
      await syncPlayerLink();
      document.dispatchEvent(new CustomEvent('clash3d-auth-ready'));
      return { username: displayName };
    },

    async logout() {
      await clearPlayerLink();
      clearSession();
    },

    async refresh() {
      const session = readSession();
      if (!session?.username) {
        clearSession();
        return null;
      }
      await syncPlayerLink();
      return { username: session.username };
    },
  };

  function escapeHtml(value) {
    return String(value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function renderAuthSlot() {
    const slot = document.querySelector('[data-auth-slot]');
    if (!slot) return;

    if (AuthAPI.isLoggedIn()) {
      const username = AuthAPI.getUsername();
      slot.innerHTML = `
        <span class="auth-user">Hi, ${escapeHtml(username)}</span>
        <button class="button button-secondary auth-btn" type="button" data-auth-logout>Log out</button>
      `;
      slot.querySelector('[data-auth-logout]')?.addEventListener('click', async () => {
        await AuthAPI.logout();
        window.location.reload();
      });
      return;
    }

    const onLoginPage = /login\.html$/i.test(window.location.pathname);
    slot.innerHTML = onLoginPage
      ? ''
      : `<a class="button button-secondary auth-btn" href="login.html">Log in</a>`;
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderAuthSlot();
    AuthAPI.refresh()
      .then(() => {
        renderAuthSlot();
        document.dispatchEvent(new CustomEvent('clash3d-auth-ready'));
      })
      .catch(() => {});
  });

  window.Clash3DAuth = AuthAPI;
})();

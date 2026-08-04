(() => {
  const TOKEN_KEY = 'clash3d-auth-token';
  const USER_KEY = 'clash3d-auth-user';
  const LINK_CODE_KEY = 'clash3d-player-link-code';

  function apiBase() {
    return String(window.API_BASE || '').replace(/\/$/, '');
  }

  function getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || '';
    } catch {
      return '';
    }
  }

  function getStoredUser() {
    try {
      return localStorage.getItem(USER_KEY) || '';
    } catch {
      return '';
    }
  }

  function setSession(token, username) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, username);
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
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

  async function api(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(`${apiBase()}${path}`, {
      ...options,
      headers,
    });

    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (!response.ok) {
      throw new Error(data.error || `Request failed (${response.status})`);
    }
    return data;
  }

  async function syncPlayerLink() {
    if (!getToken()) return null;
    const linkCode = getOrCreateLinkCode();
    try {
      return await api(`/api/playerLinks/${encodeURIComponent(linkCode)}`, {
        method: 'PUT',
        body: '{}',
      });
    } catch (error) {
      console.warn('Unable to sync Unity player link:', error);
      return null;
    }
  }

  async function clearPlayerLink() {
    const linkCode = getOrCreateLinkCode();
    try {
      await api(`/api/playerLinks/${encodeURIComponent(linkCode)}`, {
        method: 'DELETE',
        body: '{}',
      });
    } catch {
      // Ignore cleanup errors on logout.
    }
  }

  const AuthAPI = {
    getToken,
    getUsername() {
      return getStoredUser();
    },
    getPlayerLinkCode() {
      if (!getToken()) return '';
      return getOrCreateLinkCode();
    },
    isLoggedIn() {
      return Boolean(getToken() && getStoredUser());
    },
    validateCredentials,
    syncPlayerLink,

    async register(username, password) {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setSession(data.token, data.username);
      await syncPlayerLink();
      document.dispatchEvent(new CustomEvent('clash3d-auth-ready'));
      return data;
    },

    async login(username, password) {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setSession(data.token, data.username);
      await syncPlayerLink();
      document.dispatchEvent(new CustomEvent('clash3d-auth-ready'));
      return data;
    },

    async logout() {
      try {
        await clearPlayerLink();
        await api('/api/auth/logout', { method: 'POST', body: '{}' });
      } catch {
        // Clear local session even if server is unreachable.
      }
      clearSession();
    },

    async refresh() {
      if (!getToken()) {
        clearSession();
        return null;
      }
      try {
        const data = await api('/api/auth/me');
        setSession(getToken(), data.username);
        await syncPlayerLink();
        return data;
      } catch {
        clearSession();
        return null;
      }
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

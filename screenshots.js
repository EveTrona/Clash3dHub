(() => {
  const FIREBASE_CONFIG = {
    databaseURL: (window.FIREBASE_DATABASE_URL || '').trim(),
  };

  function hasFirebaseUrl() {
    const databaseUrl = FIREBASE_CONFIG.databaseURL;
    return Boolean(
      databaseUrl &&
        !databaseUrl.includes('YOUR-PROJECT-ID') &&
        !databaseUrl.includes('your-project-id')
    );
  }

  function getScreenshotsUrl() {
    return `${FIREBASE_CONFIG.databaseURL.replace(/\/$/, '')}/community/screenshots.json`;
  }

  function normalizeScreenshot(entry, key, index = 0) {
    const id = key || entry?.id || `shot-${Date.now()}-${index}`;
    const imageUrl =
      typeof entry?.imageUrl === 'string' && entry.imageUrl.trim() ? entry.imageUrl.trim() : '';
    const fileName =
      typeof entry?.fileName === 'string' && entry.fileName.trim()
        ? entry.fileName.trim()
        : `${id}.jpg`;
    const author =
      typeof entry?.author === 'string' && entry.author.trim() ? entry.author.trim() : 'Unknown';
    const source =
      typeof entry?.source === 'string' && entry.source.trim() ? entry.source.trim() : 'game';
    const createdAt = Number(entry?.createdAt) || Date.now();
    const score = Number.isFinite(Number(entry?.score)) ? Number(entry.score) : 0;

    return { id, imageUrl, fileName, author, source, createdAt, score };
  }

  function normalizeScreenshots(payload) {
    if (!payload) return [];
    if (Array.isArray(payload)) {
      return payload
        .map((entry, index) => normalizeScreenshot(entry, entry?.id, index))
        .filter((shot) => shot.imageUrl);
    }

    return Object.entries(payload)
      .map(([key, entry], index) => normalizeScreenshot(entry, key, index))
      .filter((shot) => shot.imageUrl);
  }

  async function loadScreenshotsFromFirebase() {
    if (!hasFirebaseUrl()) return null;

    try {
      const response = await fetch(getScreenshotsUrl());
      if (!response.ok) throw new Error(`Firebase read failed: ${response.status}`);

      const payload = await response.json();
      return normalizeScreenshots(payload);
    } catch (error) {
      console.warn('Unable to load screenshots from Firebase:', error);
      return null;
    }
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRelativeTime(timestamp) {
    const diffMs = Date.now() - Number(timestamp);
    if (!Number.isFinite(diffMs)) return 'Unknown time';

    const minutes = Math.round(diffMs / 60000);
    if (Math.abs(minutes) < 1) return 'Just now';
    if (Math.abs(minutes) < 60) return `${minutes}m ago`;

    const hours = Math.round(minutes / 60);
    if (Math.abs(hours) < 24) return `${hours}h ago`;

    const days = Math.round(hours / 24);
    if (Math.abs(days) < 14) return `${days}d ago`;

    return new Date(timestamp).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function sortScreenshots(shots, mode) {
    const sorted = [...shots];
    if (mode === 'score') {
      sorted.sort((a, b) => b.score - a.score || b.createdAt - a.createdAt);
    } else {
      sorted.sort((a, b) => b.createdAt - a.createdAt);
    }
    return sorted;
  }

  function mountGallery(root) {
    let sortMode = 'newest';
    let shots = [];
    let loading = false;

    root.classList.add('screenshots-root');
    root.innerHTML = `
      <div class="unity-link-panel panel" data-unity-link hidden>
        <div>
          <p class="eyebrow">Unity link</p>
          <h4 class="unity-link-title">Connect your game account</h4>
          <p class="muted unity-link-copy">
            Enter this code in Unity so screenshots upload with your web login as the author.
          </p>
        </div>
        <div class="unity-link-code-wrap">
          <code class="unity-link-code" data-unity-link-code>------</code>
          <button class="button button-secondary" type="button" data-unity-link-copy>Copy code</button>
        </div>
        <p class="muted unity-link-user">Logged in as <strong data-unity-link-user></strong></p>
      </div>
      <div class="screenshots-toolbar">
        <div class="screenshots-toolbar-meta">
          <p class="eyebrow">Live from Unity</p>
          <h3 class="screenshots-heading">Match screenshots</h3>
          <p class="muted screenshots-status" data-screenshots-status>Loading captures…</p>
        </div>
        <div class="screenshots-controls">
          <label class="screenshots-sort">
            <span class="toolbar-label">Sort</span>
            <select data-screenshots-sort>
              <option value="newest">Newest</option>
              <option value="score">Top score</option>
            </select>
          </label>
          <button class="button button-secondary" type="button" data-screenshots-refresh>Refresh</button>
        </div>
      </div>
      <div class="screenshots-grid" data-screenshots-grid></div>
      <div class="screenshots-lightbox" data-screenshots-lightbox hidden>
        <button class="screenshots-lightbox-close" type="button" aria-label="Close screenshot">&times;</button>
        <figure class="screenshots-lightbox-figure">
          <img data-lightbox-image alt="" />
          <figcaption data-lightbox-caption></figcaption>
        </figure>
      </div>
    `;

    const statusEl = root.querySelector('[data-screenshots-status]');
    const gridEl = root.querySelector('[data-screenshots-grid]');
    const sortEl = root.querySelector('[data-screenshots-sort]');
    const refreshEl = root.querySelector('[data-screenshots-refresh]');
    const lightbox = root.querySelector('[data-screenshots-lightbox]');
    const lightboxImage = root.querySelector('[data-lightbox-image]');
    const lightboxCaption = root.querySelector('[data-lightbox-caption]');
    const unityLinkPanel = root.querySelector('[data-unity-link]');
    const unityLinkCode = root.querySelector('[data-unity-link-code]');
    const unityLinkUser = root.querySelector('[data-unity-link-user]');
    const unityLinkCopyBtn = root.querySelector('[data-unity-link-copy]');

    function renderUnityLinkPanel() {
      const auth = window.Clash3DAuth;
      if (!unityLinkPanel || !auth?.isLoggedIn?.()) {
        if (unityLinkPanel) unityLinkPanel.hidden = true;
        return;
      }

      const username = auth.getUsername();
      const linkCode = auth.getPlayerLinkCode();
      unityLinkPanel.hidden = false;
      if (unityLinkCode) unityLinkCode.textContent = linkCode || '------';
      if (unityLinkUser) unityLinkUser.textContent = username;
    }

    if (unityLinkCopyBtn && unityLinkCode) {
      unityLinkCopyBtn.addEventListener('click', async () => {
        const code = unityLinkCode.textContent?.trim();
        if (!code || code === '------') return;
        try {
          await navigator.clipboard.writeText(code);
          unityLinkCopyBtn.textContent = 'Copied';
          setTimeout(() => {
            unityLinkCopyBtn.textContent = 'Copy code';
          }, 1500);
        } catch {
          unityLinkCopyBtn.textContent = 'Copy failed';
        }
      });
    }

    function closeLightbox() {
      lightbox.hidden = true;
      lightboxImage.removeAttribute('src');
      document.body.classList.remove('lightbox-open');
    }

    function openLightbox(shot) {
      lightboxImage.src = shot.imageUrl;
      lightboxImage.alt = shot.fileName;
      lightboxCaption.innerHTML = `
        <strong>Score ${escapeHtml(shot.score)}</strong>
        <span>${escapeHtml(shot.author)} · ${escapeHtml(shot.fileName)}</span>
        <span>${escapeHtml(shot.source)} · ${escapeHtml(formatRelativeTime(shot.createdAt))}</span>
      `;
      lightbox.hidden = false;
      document.body.classList.add('lightbox-open');
    }

    function render() {
      const visible = sortScreenshots(shots, sortMode);
      statusEl.textContent = visible.length
        ? `${visible.length} capture${visible.length === 1 ? '' : 's'} from the game`
        : 'No screenshots yet. Play a match and they will show up here.';

      if (!visible.length) {
        gridEl.innerHTML = `
          <div class="screenshots-empty panel">
            <h3>Waiting for the next highlight</h3>
            <p class="muted">Unity uploads land in <code>/community/screenshots</code> automatically.</p>
          </div>
        `;
        return;
      }

      gridEl.innerHTML = visible
        .map(
          (shot) => `
          <article class="screenshot-card" data-shot-id="${escapeHtml(shot.id)}">
            <button class="screenshot-thumb" type="button" aria-label="Open ${escapeHtml(shot.fileName)}">
              <img src="${escapeHtml(shot.imageUrl)}" alt="${escapeHtml(shot.fileName)}" loading="lazy" />
              <span class="screenshot-score">Score ${escapeHtml(shot.score)}</span>
            </button>
            <div class="screenshot-meta">
              <strong>${escapeHtml(shot.author)}</strong>
              <span>Score ${escapeHtml(shot.score)} · ${escapeHtml(formatRelativeTime(shot.createdAt))}</span>
            </div>
          </article>
        `
        )
        .join('');

      gridEl.querySelectorAll('.screenshot-card').forEach((card) => {
        const shot = visible.find((item) => item.id === card.dataset.shotId);
        if (!shot) return;
        card.querySelector('.screenshot-thumb')?.addEventListener('click', () => openLightbox(shot));
      });
    }

    async function refresh() {
      if (loading) return;
      loading = true;
      refreshEl.disabled = true;
      statusEl.textContent = 'Loading captures…';

      const remote = await loadScreenshotsFromFirebase();
      shots = remote === null ? [] : remote;
      if (remote === null) {
        statusEl.textContent = 'Could not reach Firebase. Check config.js and try again.';
      }

      loading = false;
      refreshEl.disabled = false;
      render();
    }

    sortEl.addEventListener('change', () => {
      sortMode = sortEl.value === 'score' ? 'score' : 'newest';
      render();
    });

    refreshEl.addEventListener('click', () => {
      refresh();
    });

    lightbox.addEventListener('click', (event) => {
      if (event.target === lightbox || event.target.closest('.screenshots-lightbox-close')) {
        closeLightbox();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !lightbox.hidden) closeLightbox();
    });

    refresh();

    renderUnityLinkPanel();
    document.addEventListener('clash3d-auth-ready', renderUnityLinkPanel);

    return {
      refresh,
      getScreenshots: () => [...shots],
    };
  }

  function boot() {
    const roots = document.querySelectorAll('[data-screenshots-root]');
    if (!roots.length) return;

    const instances = [];
    roots.forEach((root) => {
      instances.push(mountGallery(root));
    });

    window.Clash3DScreenshots = {
      loadScreenshotsFromFirebase,
      normalizeScreenshots,
      instances,
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

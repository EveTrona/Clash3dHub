(() => {
  function apiBase() {
    return String(window.API_BASE || '').replace(/\/$/, '');
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatBytes(bytes) {
    const size = Number(bytes) || 0;
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatRelativeTime(value) {
    const timestamp = new Date(value).getTime();
    const diffMs = Date.now() - timestamp;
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

  function authHeaders() {
    const headers = {};
    const token = window.Clash3DAuth?.getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }

  async function loadGames() {
    const response = await fetch(`${apiBase()}/api/games`);
    if (!response.ok) throw new Error(`Could not load games (${response.status})`);
    const payload = await response.json();
    return Array.isArray(payload) ? payload : [];
  }

  async function loadStatus() {
    try {
      const response = await fetch(`${apiBase()}/api/games/status`);
      if (!response.ok) return null;
      return response.json();
    } catch {
      return null;
    }
  }

  function uploadGame({ file, title, description, version, onProgress }) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${apiBase()}/api/games`);
      const token = window.Clash3DAuth?.getToken?.();
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      });

      xhr.onload = () => {
        let data = {};
        try {
          data = JSON.parse(xhr.responseText || '{}');
        } catch {
          data = {};
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data);
          return;
        }
        reject(new Error(data.error || `Upload failed (${xhr.status})`));
      };

      xhr.onerror = () => reject(new Error('Network error during upload.'));
      xhr.ontimeout = () => reject(new Error('Upload timed out. Try a smaller APK or check the VM network.'));

      const form = new FormData();
      form.append('file', file);
      form.append('title', title);
      form.append('description', description);
      form.append('version', version);
      xhr.send(form);
    });
  }

  function mountLibrary(root) {
    let games = [];
    let loading = false;
    let status = null;

    root.classList.add('games-root');
    root.innerHTML = `
      <div class="game-login-hint panel" data-game-login-hint hidden>
        <div>
          <p class="eyebrow">Need to publish?</p>
          <h3 class="game-upload-title">Log in to upload an APK</h3>
          <p class="muted game-upload-copy">Anyone can download published builds. Only the uploader can delete them.</p>
        </div>
        <a class="button" href="login.html">Log in to upload</a>
      </div>
      <div class="game-upload panel" data-game-upload hidden>
        <div>
          <p class="eyebrow">Publish a build</p>
          <h3 class="game-upload-title">Upload an APK</h3>
          <p class="muted game-upload-copy">
            Files are written to this server’s disk (<code>uploads/games</code>) and listed for everyone to download.
          </p>
        </div>
        <form class="game-upload-form" data-game-upload-form>
          <label>
            Title
            <input type="text" name="title" maxlength="120" required placeholder="Clash3D Arena" data-game-title />
          </label>
          <label>
            Version
            <input type="text" name="version" maxlength="32" value="1.0" placeholder="1.0" data-game-version />
          </label>
          <label class="game-upload-span">
            Description
            <textarea name="description" maxlength="1000" rows="3" placeholder="What is new in this build?" data-game-description></textarea>
          </label>
          <label class="game-upload-span">
            APK file
            <input type="file" accept=".apk,application/vnd.android.package-archive" required data-game-file />
          </label>
          <div class="game-upload-actions">
            <button class="button" type="submit" data-game-submit>Upload APK</button>
            <p class="muted game-upload-status" data-game-upload-status></p>
          </div>
          <div class="game-upload-progress" data-game-progress hidden>
            <div class="game-upload-progress-bar" data-game-progress-bar></div>
          </div>
        </form>
      </div>
      <div class="games-toolbar">
        <div>
          <p class="eyebrow">Community builds</p>
          <h2 class="games-heading">Downloadable games</h2>
          <p class="muted games-status" data-games-status>Loading builds…</p>
        </div>
        <button class="button button-secondary" type="button" data-games-refresh>Refresh</button>
      </div>
      <div class="games-grid" data-games-grid></div>
    `;

    const uploadPanel = root.querySelector('[data-game-upload]');
    const loginHint = root.querySelector('[data-game-login-hint]');
    const uploadForm = root.querySelector('[data-game-upload-form]');
    const titleInput = root.querySelector('[data-game-title]');
    const versionInput = root.querySelector('[data-game-version]');
    const descriptionInput = root.querySelector('[data-game-description]');
    const fileInput = root.querySelector('[data-game-file]');
    const submitBtn = root.querySelector('[data-game-submit]');
    const uploadStatus = root.querySelector('[data-game-upload-status]');
    const progressWrap = root.querySelector('[data-game-progress]');
    const progressBar = root.querySelector('[data-game-progress-bar]');
    const statusEl = root.querySelector('[data-games-status]');
    const gridEl = root.querySelector('[data-games-grid]');
    const refreshEl = root.querySelector('[data-games-refresh]');

    function currentUsername() {
      return window.Clash3DAuth?.getUsername?.() || '';
    }

    function renderUploadPanel() {
      const loggedIn = Boolean(window.Clash3DAuth?.isLoggedIn?.());
      if (uploadPanel) uploadPanel.hidden = !loggedIn;
      if (loginHint) loginHint.hidden = loggedIn;
      if (uploadStatus && !loggedIn) {
        uploadStatus.textContent = '';
      }
    }

    function setProgress(percent) {
      if (!progressWrap || !progressBar) return;
      if (percent == null) {
        progressWrap.hidden = true;
        progressBar.style.width = '0%';
        return;
      }
      progressWrap.hidden = false;
      progressBar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
    }

    function render() {
      const totalEl = document.querySelector('[data-games-total]');
      if (totalEl) totalEl.textContent = String(games.length);

      statusEl.textContent = games.length
        ? `${games.length} build${games.length === 1 ? '' : 's'} ready to install`
        : 'No APKs yet. Log in and upload the first build.';

      if (!games.length) {
        gridEl.innerHTML = `
          <div class="games-empty panel">
            <h3>The library is empty</h3>
            <p class="muted">Upload a signed or debug APK. Others can install it from this page after download.</p>
          </div>
        `;
        return;
      }

      const me = currentUsername();
      gridEl.innerHTML = games
        .map((game) => {
          const canDelete = me && game.author === me;
          return `
            <article class="game-card panel" data-game-id="${escapeHtml(game.id)}">
              <div class="game-card-badge">APK</div>
              <h3>${escapeHtml(game.title)}</h3>
              <p class="game-card-version">v${escapeHtml(game.version || '1.0')}</p>
              <p class="muted game-card-copy">${escapeHtml(game.description || 'No description provided.')}</p>
              <dl class="game-card-meta">
                <div><dt>Author</dt><dd>${escapeHtml(game.author)}</dd></div>
                <div><dt>Size</dt><dd>${escapeHtml(formatBytes(game.fileSize))}</dd></div>
                <div><dt>Downloads</dt><dd>${escapeHtml(game.downloadCount)}</dd></div>
                <div><dt>Posted</dt><dd>${escapeHtml(formatRelativeTime(game.createdAt))}</dd></div>
              </dl>
              <div class="game-card-actions">
                <a class="button" href="${escapeHtml(apiBase() + (game.downloadUrl || `/api/games/${game.id}/download`))}">Download APK</a>
                ${canDelete ? '<button class="button button-secondary" type="button" data-game-delete>Delete</button>' : ''}
              </div>
            </article>
          `;
        })
        .join('');

      gridEl.querySelectorAll('[data-game-delete]').forEach((button) => {
        button.addEventListener('click', async () => {
          const card = button.closest('[data-game-id]');
          const id = card?.dataset.gameId;
          if (!id) return;
          if (!window.confirm('Delete this APK from the server?')) return;
          button.disabled = true;
          try {
            const response = await fetch(`${apiBase()}/api/games/${encodeURIComponent(id)}`, {
              method: 'DELETE',
              headers: authHeaders(),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || 'Delete failed.');
            await refresh();
          } catch (error) {
            button.disabled = false;
            window.alert(error.message || 'Delete failed.');
          }
        });
      });
    }

    async function refresh() {
      if (loading) return;
      loading = true;
      refreshEl.disabled = true;
      statusEl.textContent = 'Loading builds…';
      try {
        games = await loadGames();
        render();
      } catch (error) {
        games = [];
        statusEl.textContent = error.message || 'Could not reach API. Start the server and try again.';
        gridEl.innerHTML = `
          <div class="games-empty panel">
            <h3>Could not load games</h3>
            <p class="muted">${escapeHtml(error.message || 'Check PostgreSQL on the VM, then refresh.')}</p>
          </div>
        `;
      } finally {
        loading = false;
        refreshEl.disabled = false;
      }
    }

    if (uploadForm && fileInput) {
      uploadForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!window.Clash3DAuth?.isLoggedIn?.()) {
          uploadStatus.textContent = 'Please log in before uploading.';
          return;
        }

        const file = fileInput.files?.[0];
        if (!file) {
          uploadStatus.textContent = 'Choose an APK first.';
          return;
        }
        if (!/\.apk$/i.test(file.name)) {
          uploadStatus.textContent = 'Only .apk files are allowed.';
          return;
        }
        if (status?.maxFileSize && file.size > status.maxFileSize) {
          uploadStatus.textContent = `APK must be ${status.maxFileSizeLabel || formatBytes(status.maxFileSize)} or smaller.`;
          return;
        }

        submitBtn.disabled = true;
        setProgress(0);
        uploadStatus.textContent = 'Uploading to the VM disk…';

        try {
          await uploadGame({
            file,
            title: titleInput.value.trim(),
            description: descriptionInput.value.trim(),
            version: versionInput.value.trim() || '1.0',
            onProgress: (percent) => {
              setProgress(percent);
              uploadStatus.textContent = `Uploading… ${percent}%`;
            },
          });
          uploadForm.reset();
          if (versionInput) versionInput.value = '1.0';
          setProgress(100);
          uploadStatus.textContent = 'Upload complete. The APK is now public.';
          await refresh();
        } catch (error) {
          uploadStatus.textContent = error.message || 'Upload failed.';
        } finally {
          submitBtn.disabled = false;
          setTimeout(() => setProgress(null), 800);
        }
      });
    }

    refreshEl.addEventListener('click', () => {
      refresh();
    });

    renderUploadPanel();
    document.addEventListener('clash3d-auth-ready', () => {
      renderUploadPanel();
      render();
    });

    loadStatus().then((info) => {
      status = info;
      const limitEl = document.querySelector('[data-games-limit]');
      if (limitEl && info?.maxFileSizeLabel) limitEl.textContent = info.maxFileSizeLabel;
      if (uploadStatus && info && !info.configured) {
        uploadStatus.textContent = 'uploads/games is not writable on this VM.';
      }
    });

    refresh();

    return { refresh };
  }

  function boot() {
    const roots = document.querySelectorAll('[data-games-root]');
    if (!roots.length) return;
    const instances = [];
    roots.forEach((root) => {
      instances.push(mountLibrary(root));
    });
    window.Clash3DGames = { loadGames, instances };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

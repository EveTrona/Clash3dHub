document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.querySelector('.menu-toggle');
  const nav = document.querySelector('.topnav');
  const demoButton = document.getElementById('demo-btn');
  const livePosts = document.getElementById('live-posts');
  const currentDate = document.getElementById('current-date');

  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      document.body.classList.toggle('nav-open');
    });
  }

  if (demoButton) {
    demoButton.addEventListener('click', () => {
      document.body.classList.toggle('demo-mode');
      demoButton.textContent = document.body.classList.contains('demo-mode')
        ? 'Preview mode on'
        : 'Preview mode';
    });
  }

  if (livePosts && window.Clash3DCommunity?.CommunityAPI) {
    window.Clash3DCommunity.CommunityAPI.getMessages().then((messages) => {
      livePosts.textContent = String(messages.length);
    });
  } else if (livePosts && Array.isArray(window.COMMUNITY_MESSAGES)) {
    livePosts.textContent = String(window.COMMUNITY_MESSAGES.length);
  }

  const apkCount = document.getElementById('apk-count');
  if (apkCount) {
    const apiBase = String(window.API_BASE || '').replace(/\/$/, '');
    fetch(`${apiBase}/api/games`)
      .then((response) => (response.ok ? response.json() : []))
      .then((games) => {
        apkCount.textContent = String(Array.isArray(games) ? games.length : 0);
      })
      .catch(() => {
        apkCount.textContent = '0';
      });
  }

  if (currentDate) {
    currentDate.textContent = new Date().toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
});

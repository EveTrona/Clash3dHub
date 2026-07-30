(() => {
  const STORAGE_KEY = 'clash3d-blog-posts';
  const FIREBASE_CONFIG = {
    databaseURL: (window.FIREBASE_DATABASE_URL || localStorage.getItem('clash3d-firebase-db-url') || '').trim(),
  };

  function getSeedPosts() {
    return Array.isArray(window.BLOG_POSTS) ? window.BLOG_POSTS : [];
  }

  function normalizePost(post, index = 0) {
    return {
      id: post?.id || `post-${Date.now()}-${index}`,
      title: typeof post?.title === 'string' ? post.title : 'Untitled',
      excerpt: typeof post?.excerpt === 'string' ? post.excerpt : '',
      category: typeof post?.category === 'string' && post.category.trim() ? post.category : 'General',
      author: typeof post?.author === 'string' && post.author.trim() ? post.author : 'Clash3D Team',
      date: post?.date || new Date().toISOString().slice(0, 10),
      readTime: Number(post?.readTime) || 5,
      featured: Boolean(post?.featured),
    };
  }

  function normalizePosts(posts) {
    return (Array.isArray(posts) ? posts : []).map((post, index) => normalizePost(post, index));
  }

  function hasFirebaseUrl(databaseUrl = FIREBASE_CONFIG.databaseURL) {
    return Boolean(
      databaseUrl &&
        !databaseUrl.includes('YOUR-PROJECT-ID') &&
        !databaseUrl.includes('your-project-id')
    );
  }

  function getFirebasePostsUrl(databaseUrl = FIREBASE_CONFIG.databaseURL) {
    return `${databaseUrl.replace(/\/$/, '')}/blog/posts.json`;
  }

  async function loadPostsFromFirebase() {
    if (!hasFirebaseUrl()) return null;

    try {
      const response = await fetch(getFirebasePostsUrl());
      if (!response.ok) throw new Error(`Firebase read failed: ${response.status}`);

      const payload = await response.json();
      if (!payload) return [];

      return normalizePosts(Array.isArray(payload) ? payload : Object.values(payload));
    } catch (error) {
      console.warn('Unable to load blog posts from Firebase:', error);
      return null;
    }
  }

  async function savePostsToFirebase(posts) {
    if (!hasFirebaseUrl()) return false;

    try {
      const response = await fetch(getFirebasePostsUrl(), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(posts),
      });

      if (!response.ok) throw new Error(`Firebase write failed: ${response.status}`);
      return true;
    } catch (error) {
      console.warn('Unable to save blog posts to Firebase:', error);
      return false;
    }
  }

  const BlogAPI = {
    getDatabaseUrl() {
      return FIREBASE_CONFIG.databaseURL;
    },

    setDatabaseUrl(url) {
      const normalized = url.trim().replace(/\/$/, '');
      window.FIREBASE_DATABASE_URL = normalized;
      FIREBASE_CONFIG.databaseURL = normalized;
      if (normalized) {
        localStorage.setItem('clash3d-firebase-db-url', normalized);
      }
      return normalized;
    },

    async getPosts() {
      try {
        const remotePosts = await loadPostsFromFirebase();
        if (remotePosts !== null) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(remotePosts));
          return remotePosts;
        }

        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length) {
            return normalizePosts(parsed);
          }
        }

        return normalizePosts(getSeedPosts());
      } catch (error) {
        console.warn('Unable to read blog posts:', error);
        return normalizePosts(getSeedPosts());
      }
    },

    async savePosts(posts) {
      const normalized = normalizePosts(posts);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      await savePostsToFirebase(normalized);
      return normalized;
    },

    async seedFirebaseIfEmpty() {
      const remotePosts = await loadPostsFromFirebase();
      if (remotePosts === null) return { seeded: false, reason: 'not-connected' };
      if (remotePosts.length) return { seeded: false, reason: 'already-has-data' };

      const seedPosts = normalizePosts(getSeedPosts());
      if (!seedPosts.length) return { seeded: false, reason: 'no-seed-data' };

      await this.savePosts(seedPosts);
      return { seeded: true, count: seedPosts.length };
    },
  };

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function sortPosts(items, sortKey) {
    const sorted = [...items];

    switch (sortKey) {
      case 'oldest':
        return sorted.sort((a, b) => new Date(a.date) - new Date(b.date));
      case 'title-asc':
        return sorted.sort((a, b) => a.title.localeCompare(b.title));
      case 'title-desc':
        return sorted.sort((a, b) => b.title.localeCompare(a.title));
      case 'read-time':
        return sorted.sort((a, b) => (b.readTime || 0) - (a.readTime || 0));
      case 'newest':
      default:
        return sorted.sort((a, b) => new Date(b.date) - new Date(a.date));
    }
  }

  function filterPosts(items, activeCategory) {
    if (activeCategory === 'All') return items;
    return items.filter((post) => post.category === activeCategory);
  }

  function getCategories(posts) {
    return ['All', ...new Set(posts.map((post) => post.category).filter(Boolean))];
  }

  function updateHeroStats(posts) {
    const total = document.getElementById('blog-total-count');
    const categoryCount = document.getElementById('blog-category-count');

    if (total) {
      total.textContent = String(posts.length);
    }

    if (categoryCount) {
      const categories = new Set(posts.map((post) => post.category).filter(Boolean));
      categoryCount.textContent = String(categories.size);
    }
  }

  async function initBlogPage() {
    const grid = document.getElementById('blog-grid');
    const emptyState = document.getElementById('blog-empty');
    const resultCount = document.getElementById('blog-result-count');
    const sortSelect = document.getElementById('blog-sort');
    const categoryFilters = document.getElementById('blog-category-filters');
    const firebaseUrlInput = document.getElementById('blog-firebase-url-input');
    const firebaseConnectButton = document.getElementById('blog-firebase-connect-btn');
    const firebaseStatus = document.getElementById('blog-firebase-status');

    if (!grid || !sortSelect || !categoryFilters) return;

    let posts = await BlogAPI.getPosts();
    let activeCategory = 'All';
    let activeSort = sortSelect.value || 'newest';

    if (firebaseUrlInput && BlogAPI.getDatabaseUrl()) {
      firebaseUrlInput.value = BlogAPI.getDatabaseUrl();
    }

    function renderCategoryFilters() {
      const categories = getCategories(posts);

      categoryFilters.innerHTML = categories
        .map(
          (category) => `
            <button
              type="button"
              class="filter-chip${category === activeCategory ? ' active' : ''}"
              data-category="${category}"
              aria-pressed="${category === activeCategory}"
            >
              ${category}
            </button>
          `
        )
        .join('');

      categoryFilters.querySelectorAll('[data-category]').forEach((button) => {
        button.addEventListener('click', () => {
          activeCategory = button.dataset.category;
          renderCategoryFilters();
          renderPosts();
        });
      });
    }

    function renderPosts() {
      const visiblePosts = sortPosts(filterPosts(posts, activeCategory), activeSort);

      if (resultCount) {
        const label = visiblePosts.length === 1 ? 'post' : 'posts';
        resultCount.textContent = `${visiblePosts.length} ${label}`;
      }

      if (!visiblePosts.length) {
        grid.innerHTML = '';
        if (emptyState) emptyState.hidden = false;
        return;
      }

      if (emptyState) emptyState.hidden = true;

      grid.innerHTML = visiblePosts
        .map(
          (post) => `
            <article class="blog-card panel${post.featured ? ' blog-card-featured' : ''}">
              <div class="blog-card-meta">
                <span class="blog-category">${post.category}</span>
                ${post.featured ? '<span class="blog-badge">Featured</span>' : ''}
              </div>
              <h3 class="blog-card-title">${post.title}</h3>
              <p class="blog-card-excerpt">${post.excerpt}</p>
              <div class="blog-card-footer">
                <div class="blog-card-byline">
                  <span>${post.author}</span>
                  <span aria-hidden="true">·</span>
                  <time datetime="${post.date}">${formatDate(post.date)}</time>
                </div>
                <span class="blog-read-time">${post.readTime} min read</span>
              </div>
            </article>
          `
        )
        .join('');
    }

    async function refreshPosts() {
      posts = await BlogAPI.getPosts();
      updateHeroStats(posts);
      renderCategoryFilters();
      renderPosts();
    }

    async function connectFirebase() {
      if (!firebaseUrlInput || !firebaseStatus) return;

      const url = firebaseUrlInput.value.trim().replace(/\/$/, '');
      if (!url) {
        firebaseStatus.textContent = 'Add your Firebase Realtime Database URL to connect.';
        return;
      }

      if (!url.includes('firebaseio.com')) {
        firebaseStatus.textContent = 'That does not look like a Firebase Realtime Database URL.';
        return;
      }

      BlogAPI.setDatabaseUrl(url);
      firebaseStatus.textContent = 'Connecting to Firebase…';

      const seedResult = await BlogAPI.seedFirebaseIfEmpty();
      await refreshPosts();

      if (seedResult.seeded) {
        firebaseStatus.textContent = `Connected to ${url}. Seeded ${seedResult.count} sample posts.`;
        return;
      }

      if (seedResult.reason === 'already-has-data') {
        firebaseStatus.textContent = `Connected to ${url}. Loaded posts from Firebase.`;
        return;
      }

      firebaseStatus.textContent = `Connected to ${url}.`;
    }

    sortSelect.addEventListener('change', () => {
      activeSort = sortSelect.value;
      renderPosts();
    });

    if (firebaseConnectButton) {
      firebaseConnectButton.addEventListener('click', connectFirebase);
    }

    if (firebaseUrlInput) {
      firebaseUrlInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          connectFirebase();
        }
      });
    }

    updateHeroStats(posts);
    renderCategoryFilters();
    renderPosts();

    if (hasFirebaseUrl()) {
      if (firebaseStatus) {
        firebaseStatus.textContent = `Using saved Firebase URL: ${BlogAPI.getDatabaseUrl()}`;
      }

      const seedResult = await BlogAPI.seedFirebaseIfEmpty();
      await refreshPosts();

      if (firebaseStatus) {
        if (seedResult.seeded) {
          firebaseStatus.textContent = `Connected to ${BlogAPI.getDatabaseUrl()}. Seeded ${seedResult.count} sample posts.`;
        } else {
          firebaseStatus.textContent = `Connected to ${BlogAPI.getDatabaseUrl()}.`;
        }
      }
    }
  }

  document.addEventListener('DOMContentLoaded', initBlogPage);
  window.Clash3DBlog = { BlogAPI };
})();

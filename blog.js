document.addEventListener('DOMContentLoaded', async () => {
  const { BlogAPI } = window.Clash3DBlog || {};
  if (!BlogAPI) return;

  const grid = document.getElementById('blog-grid');
  const emptyState = document.getElementById('blog-empty');
  const resultCount = document.getElementById('blog-result-count');
  const sortSelect = document.getElementById('blog-sort');
  const categoryFilters = document.getElementById('blog-category-filters');

  if (!grid || !sortSelect || !categoryFilters) return;

  if (window.FIREBASE_DATABASE_URL) {
    await BlogAPI.seedFirebaseIfEmpty();
  }

  let posts = await BlogAPI.getPosts();
  let activeCategory = 'All';
  let activeSort = sortSelect.value || 'newest';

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

  function filterPosts(items) {
    if (activeCategory === 'All') return items;
    return items.filter((post) => post.category === activeCategory);
  }

  function getCategories() {
    return ['All', ...new Set(posts.map((post) => post.category).filter(Boolean))];
  }

  function updateHeroStats() {
    const total = document.getElementById('blog-total-count');
    const categoryCount = document.getElementById('blog-category-count');

    if (total) total.textContent = String(posts.length);
    if (categoryCount) {
      categoryCount.textContent = String(new Set(posts.map((post) => post.category)).size);
    }
  }

  function renderCategoryFilters() {
    const categories = getCategories();

    categoryFilters.innerHTML = categories
      .map(
        (category) => `
          <button
            type="button"
            class="filter-chip${category === activeCategory ? ' active' : ''}"
            data-category="${category}"
            aria-pressed="${category === activeCategory}"
          >
            ${BlogAPI.escapeHtml(category)}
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
    const visiblePosts = sortPosts(filterPosts(posts), activeSort);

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
          <a
            class="blog-card panel blog-card-link${post.featured ? ' blog-card-featured' : ''}"
            href="blog-post.html?id=${encodeURIComponent(post.id)}"
          >
            <div class="blog-card-meta">
              <span class="blog-category">${BlogAPI.escapeHtml(post.category)}</span>
              ${post.featured ? '<span class="blog-badge">Featured</span>' : ''}
            </div>
            <h3 class="blog-card-title">${BlogAPI.escapeHtml(post.title)}</h3>
            <p class="blog-card-excerpt">${BlogAPI.escapeHtml(post.excerpt)}</p>
            <div class="blog-card-footer">
              <div class="blog-card-byline">
                <span>${BlogAPI.escapeHtml(post.author)}</span>
                <span aria-hidden="true">·</span>
                <time datetime="${post.date}">${BlogAPI.formatDate(post.date)}</time>
              </div>
              <span class="blog-read-time">${post.readTime} min read</span>
            </div>
          </a>
        `
      )
      .join('');
  }

  sortSelect.addEventListener('change', () => {
    activeSort = sortSelect.value;
    renderPosts();
  });

  updateHeroStats();
  renderCategoryFilters();
  renderPosts();
});

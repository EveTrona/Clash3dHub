document.addEventListener('DOMContentLoaded', () => {
  const posts = Array.isArray(window.BLOG_POSTS) ? [...window.BLOG_POSTS] : [];
  const grid = document.getElementById('blog-grid');
  const emptyState = document.getElementById('blog-empty');
  const resultCount = document.getElementById('blog-result-count');
  const sortSelect = document.getElementById('blog-sort');
  const categoryFilters = document.getElementById('blog-category-filters');

  if (!grid || !sortSelect || !categoryFilters) return;

  let activeCategory = 'All';
  let activeSort = sortSelect.value || 'newest';

  const categories = ['All', ...new Set(posts.map((post) => post.category).filter(Boolean))];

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

  function filterPosts(items) {
    if (activeCategory === 'All') return items;
    return items.filter((post) => post.category === activeCategory);
  }

  function renderCategoryFilters() {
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

  sortSelect.addEventListener('change', () => {
    activeSort = sortSelect.value;
    renderPosts();
  });

  renderCategoryFilters();
  renderPosts();
});

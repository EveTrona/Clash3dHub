document.addEventListener('DOMContentLoaded', async () => {
  const { BlogAPI } = window.Clash3DBlog || {};
  if (!BlogAPI) return;

  const article = document.getElementById('blog-post-article');
  const notFound = document.getElementById('blog-post-not-found');
  const relatedGrid = document.getElementById('blog-related-grid');
  const breadcrumbCategory = document.getElementById('blog-breadcrumb-category');

  if (!article) return;

  const postId = new URLSearchParams(window.location.search).get('id');

  if (!postId) {
    article.hidden = true;
    if (notFound) notFound.hidden = false;
    return;
  }

  if (window.FIREBASE_DATABASE_URL) {
    await BlogAPI.seedFirebaseIfEmpty();
  }

  const post = await BlogAPI.getPostById(postId);

  if (!post) {
    article.hidden = true;
    if (notFound) notFound.hidden = false;
    document.title = 'Post not found — Clash3D Blog';
    return;
  }

  document.title = `${post.title} — Clash3D Blog`;

  if (breadcrumbCategory) {
    breadcrumbCategory.textContent = post.category;
  }

  const contentHtml = post.content
    .map((paragraph) => `<p>${BlogAPI.escapeHtml(paragraph)}</p>`)
    .join('');

  article.innerHTML = `
    <header class="blog-post-header">
      <div class="blog-card-meta">
        <span class="blog-category">${BlogAPI.escapeHtml(post.category)}</span>
        ${post.featured ? '<span class="blog-badge">Featured</span>' : ''}
      </div>
      <h1>${BlogAPI.escapeHtml(post.title)}</h1>
      <div class="blog-post-byline">
        <span>${BlogAPI.escapeHtml(post.author)}</span>
        <span aria-hidden="true">·</span>
        <time datetime="${post.date}">${BlogAPI.formatDate(post.date)}</time>
        <span aria-hidden="true">·</span>
        <span>${post.readTime} min read</span>
      </div>
      <p class="blog-post-lead">${BlogAPI.escapeHtml(post.excerpt)}</p>
    </header>
    <div class="blog-post-content">
      ${contentHtml}
    </div>
  `;
  article.hidden = false;

  if (relatedGrid) {
    const related = await BlogAPI.getRelatedPosts(post.id, post.category, 3);

    if (!related.length) {
      relatedGrid.closest('.blog-related')?.remove();
      return;
    }

    relatedGrid.innerHTML = related
      .map(
        (item) => `
          <a class="blog-card panel blog-card-link" href="blog-post.html?id=${encodeURIComponent(item.id)}">
            <div class="blog-card-meta">
              <span class="blog-category">${BlogAPI.escapeHtml(item.category)}</span>
            </div>
            <h3 class="blog-card-title">${BlogAPI.escapeHtml(item.title)}</h3>
            <p class="blog-card-excerpt">${BlogAPI.escapeHtml(item.excerpt)}</p>
            <div class="blog-card-footer">
              <div class="blog-card-byline">
                <span>${BlogAPI.escapeHtml(item.author)}</span>
              </div>
              <span class="blog-read-time">${item.readTime} min read</span>
            </div>
          </a>
        `
      )
      .join('');
  }
});

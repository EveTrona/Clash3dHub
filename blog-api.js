(() => {
  const STORAGE_KEY = 'clash3d-blog-posts';

  function apiBase() {
    return String(window.API_BASE || '').replace(/\/$/, '');
  }

  function getSeedPosts() {
    return Array.isArray(window.BLOG_POSTS) ? window.BLOG_POSTS : [];
  }

  function buildDefaultContent(post) {
    const categoryBlurbs = {
      Strategy: [
        'The best squads treat lane tempo like a resource. Spend pressure when you have numbers, then recover before the counter-push.',
        'Run a few dry reps in custom matches before ranked. Under pressure, you will fall back to whatever feels automatic.',
      ],
      Guides: [
        'Pick one adjustment per scrim night. Changing too many habits at once makes it hard to tell what actually worked.',
        'Keep captain callouts short and repeatable so every teammate can echo them during chaotic fights.',
      ],
      Updates: [
        'These changes are live in ranked and community cup qualifiers. Casual queues may roll out on a staggered schedule.',
        'Rebuild your deck after each patch — small stat shifts can quietly break synergies from last season.',
      ],
      Community: [
        'Share clips and VODs in the community hub. Strong submissions may be featured in the monthly highlight reel.',
        'Tag your squad when you post so recruiters and scrim partners can find you faster.',
      ],
    };

    return [
      post.excerpt,
      ...(categoryBlurbs[post.category] || categoryBlurbs.Guides),
      `— ${post.author}`,
    ];
  }

  function normalizePost(post, index = 0) {
    const excerpt = typeof post?.excerpt === 'string' ? post.excerpt : '';
    const category =
      typeof post?.category === 'string' && post.category.trim() ? post.category : 'General';
    const author =
      typeof post?.author === 'string' && post.author.trim() ? post.author : 'Clash3D Team';
    const title = typeof post?.title === 'string' ? post.title : 'Untitled';

    const content =
      Array.isArray(post?.content) && post.content.length
        ? post.content.filter((paragraph) => typeof paragraph === 'string' && paragraph.trim())
        : buildDefaultContent({ excerpt, category, author, title });

    return {
      id: post?.id || `post-${Date.now()}-${index}`,
      title,
      excerpt,
      content,
      category,
      author,
      date: post?.date || new Date().toISOString().slice(0, 10),
      readTime: Number(post?.readTime) || 5,
      featured: Boolean(post?.featured),
    };
  }

  function normalizePosts(posts) {
    return (Array.isArray(posts) ? posts : []).map((post, index) => normalizePost(post, index));
  }

  async function loadPostsFromApi() {
    try {
      const response = await fetch(`${apiBase()}/api/blog/posts`);
      if (!response.ok) throw new Error(`API read failed: ${response.status}`);
      const payload = await response.json();
      return normalizePosts(Array.isArray(payload) ? payload : []);
    } catch (error) {
      console.warn('Unable to load blog posts from API:', error);
      return null;
    }
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const BlogAPI = {
    formatDate,
    escapeHtml,

    async getPosts() {
      try {
        const remotePosts = await loadPostsFromApi();
        if (remotePosts !== null && remotePosts.length) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(remotePosts));
          return remotePosts;
        }

        // API empty: fall back to local seed data
        if (remotePosts !== null && !remotePosts.length) {
          const seeded = normalizePosts(getSeedPosts());
          localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
          return seeded;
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

    async getPostById(postId) {
      const posts = await this.getPosts();
      return posts.find((post) => post.id === postId) || null;
    },

    async getRelatedPosts(postId, category, limit = 3) {
      const posts = await this.getPosts();
      return posts
        .filter((post) => post.id !== postId && post.category === category)
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, limit);
    },

    async savePosts(posts) {
      const normalized = normalizePosts(posts);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      return normalized;
    },
  };

  window.Clash3DBlog = { BlogAPI };
})();

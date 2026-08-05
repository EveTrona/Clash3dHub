(() => {
  const STORAGE_KEY = 'clash3d-community-messages';
  const PROFILE_KEY = 'clash3d-community-profile';
  const MAX_MESSAGES = 80;
  const MAX_FILE_SIZE = 250 * 1024;
  function apiBase() {
    return String(window.API_BASE || '').replace(/\/$/, '');
  }

  function authHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    const token = window.Clash3DAuth?.getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }

  const seedMessages = () =>
    Array.isArray(window.COMMUNITY_MESSAGES) && window.COMMUNITY_MESSAGES.length
      ? window.COMMUNITY_MESSAGES
      : [
          {
            id: 'msg-fallback',
            username: 'Nova',
            text: 'Welcome to the Clash3D community hub. Share your best runs and squad calls!',
            timestamp: new Date().toISOString(),
            replies: [],
            comments: [],
            emojis: [],
          },
        ];

  function normalizeReply(reply, fallbackTimestamp) {
    return {
      id: reply?.id || `reply-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      username: typeof reply?.username === 'string' && reply.username.trim() ? reply.username : 'Guest',
      text: typeof reply?.text === 'string' ? reply.text : '',
      timestamp: reply?.timestamp || fallbackTimestamp,
    };
  }

  function normalizeComment(comment, fallbackTimestamp, depth = 0) {
    return {
      id: comment?.id || `comment-${Date.now()}-${depth}-${Math.random().toString(16).slice(2)}`,
      username: typeof comment?.username === 'string' && comment.username.trim() ? comment.username : 'Guest',
      text: typeof comment?.text === 'string' ? comment.text : '',
      timestamp: comment?.timestamp || fallbackTimestamp,
      replies: Array.isArray(comment?.replies)
        ? comment.replies.map((reply) => normalizeReply(reply, fallbackTimestamp))
        : [],
    };
  }

  function normalizeEmoji(emoji) {
    return {
      id: emoji?.id || `emoji-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      label: emoji?.label || emoji?.name || '👍',
      count: Number(emoji?.count) || 1,
      users: Array.isArray(emoji?.users) ? emoji.users : [],
    };
  }

  function normalizeMessage(message, index = 0) {
    const fallbackTimestamp = message?.timestamp || new Date().toISOString();
    return {
      id: message?.id || `msg-${Date.now()}-${index}`,
      username: typeof message?.username === 'string' && message.username.trim() ? message.username : 'Guest',
      text: typeof message?.text === 'string' ? message.text : '',
      timestamp: fallbackTimestamp,
      attachment: message?.attachment || null,
      replies: Array.isArray(message?.replies)
        ? message.replies.map((reply) => normalizeReply(reply, fallbackTimestamp))
        : [],
      comments: Array.isArray(message?.comments)
        ? message.comments.map((comment, commentIndex) => normalizeComment(comment, fallbackTimestamp, commentIndex))
        : [],
      emojis: Array.isArray(message?.emojis)
        ? message.emojis.map((emoji) => normalizeEmoji(emoji))
        : [],
    };
  }

  function normalizeMessages(messages) {
    return (Array.isArray(messages) ? messages : []).map((message, index) => normalizeMessage(message, index));
  }

  const REACTION_OPTIONS = ['👍', '🔥', '👏', '❤️'];

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function createId(prefix) {
    return crypto.randomUUID ? crypto.randomUUID() : `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  async function loadMessagesFromApi() {
    try {
      const response = await fetch(`${apiBase()}/api/messages`);
      if (!response.ok) throw new Error(`API read failed: ${response.status}`);
      const payload = await response.json();
      return normalizeMessages(Array.isArray(payload) ? payload : []);
    } catch (error) {
      console.warn('Unable to load messages from API:', error);
      return null;
    }
  }

  const CommunityAPI = {
    async getMessages() {
      try {
        const remoteMessages = await loadMessagesFromApi();
        if (remoteMessages !== null) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(remoteMessages));
          return remoteMessages;
        }

        const stored = localStorage.getItem(STORAGE_KEY);
        if (!stored) return normalizeMessages(seedMessages());
        const parsed = JSON.parse(stored);
        return normalizeMessages(
          Array.isArray(parsed) && parsed.length ? parsed : seedMessages()
        );
      } catch (error) {
        console.warn('Unable to read chat messages:', error);
        return normalizeMessages(seedMessages());
      }
    },

    async saveMessages(messages) {
      const trimmed = normalizeMessages(messages).slice(-MAX_MESSAGES);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
      return trimmed;
    },

    async addMessage(message) {
      const response = await fetch(`${apiBase()}/api/messages`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          id: message.id,
          text: message.text,
          timestamp: message.timestamp,
          attachment: message.attachment || null,
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Failed to post (${response.status})`);
      }
      const updated = normalizeMessages(await response.json());
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      return updated;
    },

    async getProfile() {
      try {
        return localStorage.getItem(PROFILE_KEY) || 'Guest';
      } catch (error) {
        console.warn('Unable to read profile:', error);
        return 'Guest';
      }
    },

    async saveProfile(username) {
      localStorage.setItem(PROFILE_KEY, username);
      return username;
    },

    async seedFirebaseIfEmpty() {
      return { seeded: false, reason: 'api-mode' };
    },

    async addReply(messageId, reply) {
      const response = await fetch(`${apiBase()}/api/messages/${encodeURIComponent(messageId)}/replies`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          id: reply.id,
          text: reply.text,
          timestamp: reply.timestamp,
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Failed to reply (${response.status})`);
      }
      const updated = normalizeMessages(await response.json());
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      return updated;
    },

    async toggleReaction(messageId, emojiLabel, username) {
      const response = await fetch(
        `${apiBase()}/api/messages/${encodeURIComponent(messageId)}/reactions`,
        {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ emoji: emojiLabel, username }),
        }
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Failed to react (${response.status})`);
      }
      const updated = normalizeMessages(await response.json());
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      return updated;
    },
  };

  function createMarkup() {
    const existingRoot = document.getElementById('clash3d-community-root');
    if (existingRoot) return existingRoot;

    const target = document.querySelector('[data-community-root]') || document.body;
    const root = document.createElement('section');
    root.id = 'clash3d-community-root';
    root.innerHTML = `
      <style>
        #clash3d-community-root {
          font-family: 'Nunito', 'Segoe UI', system-ui, sans-serif;
          max-width: 760px;
          margin: 24px auto;
          padding: 20px;
          border-radius: 28px;
          background: var(--panel);
          color: var(--text);
          border: 2px solid var(--border-soft);
          box-shadow: var(--shadow);
        }

        #clash3d-community-root h2 {
          margin: 0 0 6px;
          font-size: 1.6rem;
          color: var(--text-strong);
        }

        #clash3d-community-root p {
          margin: 0 0 14px;
          color: var(--muted);
          line-height: 1.55;
        }

        .community-panel {
          display: grid;
          gap: 12px;
        }

        .community-form {
          display: grid;
          gap: 10px;
          padding: 16px;
          border-radius: 20px;
          background: var(--panel-strong);
          border: 2px solid var(--border-soft);
        }

        .community-form input,
        .community-form textarea,
        .community-form button {
          border: 2px solid var(--border-soft);
          border-radius: 14px;
          padding: 10px 12px;
          font-size: 0.95rem;
          font-family: inherit;
        }

        .community-form input,
        .community-form textarea {
          background: #fff;
          color: var(--text);
        }

        .community-form textarea {
          min-height: 80px;
          resize: vertical;
        }

        .community-form button {
          background: linear-gradient(180deg, #8fd456 0%, var(--accent) 100%);
          color: white;
          border-color: rgba(255, 255, 255, 0.5);
          cursor: pointer;
          font-weight: 800;
          box-shadow: 0 3px 0 rgba(95, 168, 56, 0.3);
        }

        .community-form button:hover {
          filter: brightness(1.03);
        }

        .community-search {
          margin-top: 4px;
        }

        .community-search input {
          width: 100%;
          border: 2px solid var(--border-soft);
          border-radius: 999px;
          padding: 10px 14px;
          background: #fff;
          color: var(--text);
          font-size: 0.95rem;
        }

        .community-search input::placeholder {
          color: var(--muted);
        }

        .community-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          align-items: center;
        }

        .community-file {
          color: var(--text);
          font-size: 0.9rem;
        }

        .community-messages {
          display: grid;
          gap: 10px;
          margin-top: 4px;
        }

        .message-card {
          padding: 14px 16px;
          border-radius: 18px;
          background: #fff;
          border: 2px solid var(--border-soft);
          display: grid;
          gap: 8px;
          box-shadow: var(--shadow-soft);
        }

        .message-card strong {
          color: var(--accent-dark);
        }

        .message-meta {
          display: flex;
          justify-content: space-between;
          gap: 8px;
          font-size: 0.8rem;
          color: var(--muted);
          margin-bottom: 2px;
        }

        .message-activity {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          font-size: 0.8rem;
          color: var(--muted);
        }

        .message-subthread {
          display: grid;
          gap: 6px;
          padding: 10px 12px;
          border-radius: 14px;
          background: var(--panel-strong);
          border: 2px solid var(--border-soft);
        }

        .message-subthread-title {
          font-size: 0.78rem;
          font-weight: 800;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--accent-2);
        }

        .message-subthread-item {
          font-size: 0.9rem;
          color: var(--text);
        }

        .message-emojis {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .emoji-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 5px 10px;
          border-radius: 999px;
          background: rgba(126, 200, 80, 0.2);
          color: var(--accent-dark);
          font-size: 0.86rem;
          border: 2px solid transparent;
          cursor: pointer;
          font-weight: 700;
        }

        .emoji-pill.active {
          background: rgba(110, 181, 217, 0.25);
          border-color: var(--accent-2);
          color: #3d7a9e;
        }

        .message-toolbar {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          align-items: center;
          margin-top: 4px;
        }

        .message-toolbar button {
          border: 2px solid var(--border-soft);
          background: var(--panel-strong);
          color: var(--text);
          border-radius: 999px;
          padding: 6px 12px;
          font-size: 0.82rem;
          font-weight: 700;
          cursor: pointer;
          font-family: inherit;
        }

        .message-toolbar button:hover {
          background: rgba(126, 200, 80, 0.15);
        }

        .reaction-picker {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }

        .reaction-picker button {
          min-width: 36px;
          padding: 6px 8px;
          font-size: 1rem;
        }

        .reply-form {
          display: grid;
          gap: 8px;
          padding: 12px;
          border-radius: 14px;
          background: var(--panel-strong);
          border: 2px solid var(--border-soft);
        }

        .reply-form input {
          border: 2px solid var(--border-soft);
          border-radius: 12px;
          padding: 10px 12px;
          background: #fff;
          color: var(--text);
          font-size: 0.92rem;
        }

        .reply-form button {
          justify-self: start;
          background: linear-gradient(180deg, #89cff0 0%, var(--accent-2) 100%);
          color: white;
          border: 2px solid rgba(255, 255, 255, 0.5);
          border-radius: 999px;
          padding: 8px 14px;
          font-weight: 800;
          cursor: pointer;
          font-family: inherit;
        }

        .reply-form button:hover {
          filter: brightness(1.05);
        }

        .attachment {
          margin-top: 8px;
          padding: 8px;
          border-radius: 12px;
          background: var(--panel-strong);
          border: 2px solid var(--border-soft);
          overflow: auto;
        }

        .attachment img {
          max-width: 100%;
          max-height: 220px;
          border-radius: 10px;
          display: block;
        }

        .status {
          font-size: 0.9rem;
          color: #c97b2e;
          font-weight: 600;
        }

        .auth-hint {
          margin: 0;
          font-size: 0.85rem;
          color: var(--muted);
        }

        .auth-hint a {
          color: var(--accent-2);
          font-weight: 700;
        }

        #username-input[readonly] {
          opacity: 0.85;
          cursor: default;
          background: var(--panel-strong);
        }
      </style>

      <div class="community-panel">
        <div>
          <h2>Clash3D Community Hub</h2>
          <p>Share your favorite lane setups, squad invites, and game-day hype for the 3-lane shooter.</p>
        </div>

        <form class="community-form" id="community-form">
          <input id="username-input" type="text" placeholder="Your gamer tag" maxlength="24" required>
          <p class="auth-hint" id="auth-hint" hidden>
            Posting as your account.
            <a href="login.html">Switch account</a>
          </p>
          <textarea id="message-input" placeholder="Write a message to the community..." maxlength="280" required></textarea>
          <div class="community-actions">
            <input id="file-input" type="file" class="community-file" accept="image/*,.txt,.json">
            <button type="submit">Send message</button>
          </div>
          <div class="status" id="status-text">Messages sync through the Clash3D API.</div>
        </form>

        <div class="community-search">
          <input id="post-search-input" type="search" placeholder="Search posts by username or keyword" aria-label="Search community posts">
        </div>
        <div class="community-messages" id="community-messages"></div>
      </div>
    `;

    target.appendChild(root);
    return root;
  }

  function renderMessages(messages, container, options = {}) {
    const { openReplyId = null, currentUsername = 'Guest' } = options;
    if (!container) return;
    container.innerHTML = '';

    if (!messages.length) {
      container.innerHTML = '<div class="message-card">No messages yet. Be the first to post.</div>';
      return;
    }

    const fragment = document.createDocumentFragment();
    messages.slice().reverse().forEach((message) => {
      const card = document.createElement('article');
      card.className = 'message-card';
      card.dataset.messageId = message.id;

      const time = new Date(message.timestamp).toLocaleString();
      const meta = document.createElement('div');
      meta.className = 'message-meta';
      meta.innerHTML = `
        <strong>${escapeHtml(message.username)}</strong>
        <span>${escapeHtml(time)}</span>
      `;
      card.appendChild(meta);

      const body = document.createElement('div');
      body.textContent = message.text;
      card.appendChild(body);

      if (message.attachment) {
        const attachment = document.createElement('div');
        attachment.className = 'attachment';

        if (message.attachment.type?.startsWith('image/')) {
          const image = document.createElement('img');
          image.src = message.attachment.data;
          image.alt = 'Shared attachment';
          attachment.appendChild(image);
        } else {
          const pre = document.createElement('pre');
          pre.textContent = message.attachment.data;
          attachment.appendChild(pre);
        }

        card.appendChild(attachment);
      }

      const toolbar = document.createElement('div');
      toolbar.className = 'message-toolbar';
      toolbar.innerHTML = `
        <button type="button" data-action="reply-toggle">
          ${openReplyId === message.id ? 'Cancel reply' : 'Reply'}
        </button>
        <div class="reaction-picker" aria-label="React to post">
          ${REACTION_OPTIONS.map(
            (emoji) => `
              <button
                type="button"
                data-action="react"
                data-emoji="${emoji}"
                aria-label="React with ${emoji}"
              >${emoji}</button>
            `
          ).join('')}
        </div>
      `;
      card.appendChild(toolbar);

      const replyForm = document.createElement('form');
      replyForm.className = 'reply-form';
      replyForm.hidden = openReplyId !== message.id;
      replyForm.innerHTML = `
        <input
          class="reply-input"
          type="text"
          maxlength="280"
          placeholder="Write a reply..."
          required
        />
        <button type="submit">Post reply</button>
      `;
      card.appendChild(replyForm);

      if ((message.replies || []).length) {
        const replies = document.createElement('div');
        replies.className = 'message-subthread';
        replies.innerHTML = '<div class="message-subthread-title">Replies</div>';
        (message.replies || []).forEach((reply) => {
          const item = document.createElement('div');
          item.className = 'message-subthread-item';
          const replyTime = new Date(reply.timestamp).toLocaleString();
          item.textContent = `${reply.username}: ${reply.text} (${replyTime})`;
          replies.appendChild(item);
        });
        card.appendChild(replies);
      }

      if ((message.comments || []).length) {
        const comments = document.createElement('div');
        comments.className = 'message-subthread';
        comments.innerHTML = '<div class="message-subthread-title">Comments</div>';
        (message.comments || []).forEach((comment) => {
          const item = document.createElement('div');
          item.className = 'message-subthread-item';
          item.textContent = `${comment.username}: ${comment.text}`;
          comments.appendChild(item);
        });
        card.appendChild(comments);
      }

      if ((message.emojis || []).length) {
        const reactions = document.createElement('div');
        reactions.className = 'message-emojis';
        (message.emojis || []).forEach((emoji) => {
          const pill = document.createElement('button');
          pill.type = 'button';
          pill.className = `emoji-pill${(emoji.users || []).includes(currentUsername) ? ' active' : ''}`;
          pill.dataset.action = 'react';
          pill.dataset.emoji = emoji.label;
          pill.textContent = `${emoji.label} ${emoji.count}`;
          reactions.appendChild(pill);
        });
        card.appendChild(reactions);
      }

      const activity = document.createElement('div');
      activity.className = 'message-activity';
      activity.innerHTML = `
        <span>${(message.replies || []).length} replies</span>
        <span>${(message.comments || []).length} comments</span>
        <span>${(message.emojis || []).reduce((sum, emoji) => sum + (emoji.count || 0), 0)} reactions</span>
      `;
      card.appendChild(activity);

      fragment.appendChild(card);
    });

    container.appendChild(fragment);
  }

  function readFileAsData(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Unable to read file'));

      if (file.type.startsWith('image/')) {
        reader.readAsDataURL(file);
      } else {
        reader.readAsText(file);
      }
    });
  }

  function filterMessages(messages, query) {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return messages;

    return messages.filter((message) => {
      const haystack = [
        message.username,
        message.text,
        message.attachment?.name || '',
        ...(message.replies || []).map((reply) => reply.text),
        ...(message.comments || []).map((comment) => comment.text),
        ...(message.emojis || []).map((emoji) => emoji.label),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(normalizedQuery);
    });
  }

  async function init() {
    if (document.getElementById('clash3d-community-root')) return;

    createMarkup();
    const form = document.getElementById('community-form');
    const usernameInput = document.getElementById('username-input');
    const messageInput = document.getElementById('message-input');
    const fileInput = document.getElementById('file-input');
    const messagesContainer = document.getElementById('community-messages');
    const statusText = document.getElementById('status-text');
    const searchInput = document.getElementById('post-search-input');

    const profileName = await CommunityAPI.getProfile();
    const loggedInUser = window.Clash3DAuth?.getUsername?.() || '';
    usernameInput.value = loggedInUser || profileName;

    if (loggedInUser) {
      usernameInput.readOnly = true;
      usernameInput.title = 'Signed in as this account';
      const hint = document.getElementById('auth-hint');
      if (hint) hint.hidden = false;
    }

    statusText.textContent = 'Connected to Clash3D API. New posts sync to PostgreSQL.';
    await CommunityAPI.seedFirebaseIfEmpty();

    let allMessages = await CommunityAPI.getMessages();
    let openReplyId = null;

    const getCurrentUsername = () =>
      window.Clash3DAuth?.getUsername?.() || usernameInput.value.trim() || 'Guest';

    const requireLoginForAction = () => {
      if (window.Clash3DAuth?.isLoggedIn?.()) return true;
      statusText.textContent = 'Please log in before posting or reacting.';
      return false;
    };

    const renderVisibleMessages = () => {
      const visibleMessages = filterMessages(allMessages, searchInput.value);
      renderMessages(visibleMessages, messagesContainer, {
        openReplyId,
        currentUsername: getCurrentUsername(),
      });
    };

    messagesContainer.addEventListener('click', async (event) => {
      const actionEl = event.target.closest('[data-action]');
      if (!actionEl) return;

      const card = actionEl.closest('[data-message-id]');
      if (!card) return;

      const messageId = card.dataset.messageId;
      if (actionEl.dataset.action === 'react' && !requireLoginForAction()) return;

      const username = getCurrentUsername();
      await CommunityAPI.saveProfile(username);

      if (actionEl.dataset.action === 'reply-toggle') {
        openReplyId = openReplyId === messageId ? null : messageId;
        renderVisibleMessages();

        if (openReplyId === messageId) {
          card.querySelector('.reply-input')?.focus();
        }
        return;
      }

      if (actionEl.dataset.action === 'react') {
        const emoji = actionEl.dataset.emoji;
        if (!emoji) return;

        allMessages = await CommunityAPI.toggleReaction(messageId, emoji, username);
        renderVisibleMessages();
      }
    });

    messagesContainer.addEventListener('submit', async (event) => {
      const form = event.target.closest('.reply-form');
      if (!form) return;

      event.preventDefault();
      if (!requireLoginForAction()) return;

      const card = form.closest('[data-message-id]');
      if (!card) return;

      const messageId = card.dataset.messageId;
      const username = getCurrentUsername();
      const input = form.querySelector('.reply-input');
      const text = input?.value.trim();

      if (!text) return;

      await CommunityAPI.saveProfile(username);
      allMessages = await CommunityAPI.addReply(messageId, {
        id: createId('reply'),
        username,
        text,
        timestamp: new Date().toISOString(),
      });

      openReplyId = null;
      renderVisibleMessages();
      statusText.textContent = 'Reply posted.';
    });

    searchInput.addEventListener('input', renderVisibleMessages);
    renderVisibleMessages();

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!requireLoginForAction()) return;

      const username = getCurrentUsername();
      const text = messageInput.value.trim();

      if (!text) {
        statusText.textContent = 'Please add a message before sending.';
        return;
      }

      await CommunityAPI.saveProfile(username);

      let attachment = null;
      const chosenFile = fileInput.files[0];
      if (chosenFile) {
        if (chosenFile.size > MAX_FILE_SIZE) {
          statusText.textContent = 'That file is too large. Try a smaller file under 250 KB.';
          return;
        }

        try {
          const data = await readFileAsData(chosenFile);
          attachment = {
            name: chosenFile.name,
            size: chosenFile.size,
            type: chosenFile.type,
            data,
          };
        } catch (error) {
          statusText.textContent = 'The file could not be attached.';
          return;
        }
      }

      const newMessage = {
        id: createId('msg'),
        username,
        text,
        timestamp: new Date().toISOString(),
        attachment,
        replies: [],
        comments: [],
        emojis: [],
      };

      try {
        const updatedMessages = await CommunityAPI.addMessage(newMessage);
        allMessages = updatedMessages;
        renderVisibleMessages();
        form.reset();
        usernameInput.value = getCurrentUsername();
        statusText.textContent = 'Message posted to the community.';
      } catch (error) {
        statusText.textContent = error.message || 'Could not post message.';
      }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
  window.Clash3DCommunity = { CommunityAPI, init };
})();

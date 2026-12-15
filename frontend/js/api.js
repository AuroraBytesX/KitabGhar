/**
 * js/api.js - Shared frontend helper for KitabGhar.
 * Handles JWT auth, fetch wrapper, clean navbar (without Guest pill), visible Logout,
 * Light/Dark Moon-Sun theme toggle, PDF/file downloads, and editorial cover rendering.
 */
const API_BASE = '/api';

const MOON_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
const SUN_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;

function getTheme() {
  return localStorage.getItem('kg_theme') === 'dark' ? 'dark' : 'light';
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('kg_theme', theme);
  const btn = document.getElementById('themeToggleBtn');
  if (btn) {
    btn.innerHTML = theme === 'dark' ? SUN_ICON : MOON_ICON;
    btn.title = theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode';
    btn.setAttribute('aria-label', btn.title);
  }
  // Sync reader surface if on reader.html
  if (document.body.classList.contains('reader-body') && !document.body.classList.contains('theme-sepia')) {
    document.body.classList.toggle('theme-night', theme === 'dark');
  }
}

function toggleTheme() {
  applyTheme(getTheme() === 'dark' ? 'light' : 'dark');
}

// Apply stored theme immediately
applyTheme(getTheme());

function getToken() { return localStorage.getItem('kg_token'); }
function getUser() {
  try { return JSON.parse(localStorage.getItem('kg_user')); } catch { return null; }
}
function setAuth(token, user) {
  localStorage.setItem('kg_token', token);
  localStorage.setItem('kg_user', JSON.stringify(user));
}
function clearAuth() {
  localStorage.removeItem('kg_token');
  localStorage.removeItem('kg_user');
}
function logout() { clearAuth(); window.location.href = 'index.html'; }

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getToken();
  if (token) headers['Authorization'] = 'Bearer ' + token;
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(API_BASE + path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

const BRAND_SVG = `<span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><rect x="2" y="2" width="44" height="44" rx="11" fill="var(--btn-bg)"/><path d="M10 20L24 10L38 20" stroke="#F7F6F2" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M13 22.5C13 21.4 13.9 20.5 15 20.5H23V35.5C20.5 34.1 17 33.8 13.8 34.4C13.3 34.5 13 34.1 13 33.6V22.5Z" fill="#F7F6F2" fill-opacity="0.95"/><path d="M35 22.5C35 21.4 34.1 20.5 33 20.5H25V35.5C27.5 34.1 31 33.8 34.2 34.4C34.7 34.5 35 34.1 35 33.6V22.5Z" fill="#99F6E4" fill-opacity="0.92"/><line x1="24" y1="20.5" x2="24" y2="36" stroke="var(--btn-bg)" stroke-width="2" stroke-linecap="round"/></svg></span>`;

function renderNav(active) {
  const brandEl = document.querySelector('.brand');
  if (brandEl && !brandEl.querySelector('.brand-mark')) {
    brandEl.insertAdjacentHTML('afterbegin', BRAND_SVG);
  }
  const user = getUser();
  const nav = document.getElementById('nav-links');
  if (!nav) return;

  let html = `<a href="index.html" class="${active === 'home' ? 'active' : ''}">Browse</a>`;
  html += `<a href="anime.html" class="${active === 'anime' ? 'active' : ''}">Anime &amp; Fan-Fic</a>`;
  if (user) {
    html += `<a href="library.html" class="${active === 'library' ? 'active' : ''}">My Library</a>`;
  }
  if (user && (user.role === 'author' || user.role === 'admin')) {
    html += `<a href="author.html" class="${active === 'author' ? 'active' : ''}">Author Studio</a>`;
  }
  if (user && user.role === 'admin') {
    html += `<a href="admin.html" class="${active === 'admin' ? 'active' : ''}">Admin Console</a>`;
  }
  if (user) {
    const roleLabel = user.role === 'user' ? 'Reader' : user.role === 'author' ? 'Author' : 'Admin';
    html += `<span class="user-pill">${escapeHtml(user.name)} &middot; ${roleLabel}</span>`;
    html += `<button type="button" class="btn btn-outline btn-sm" onclick="logout()">Logout</button>`;
  } else {
    html += `<a class="btn btn-sm" href="login.html">Login</a>`;
  }

  const theme = getTheme();
  html += `<button type="button" id="themeToggleBtn" class="theme-toggle-btn" onclick="toggleTheme()" title="${theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}" aria-label="Toggle theme">${theme === 'dark' ? SUN_ICON : MOON_ICON}</button>`;

  nav.innerHTML = html;
}

function formatPriceBadge(book) {
  const price = Number(book.price || 0);
  if (book.is_purchased) {
    return '<span class="badge badge-owned">Owned</span>';
  }
  if (price <= 0) {
    return '<span class="badge badge-free">Open Source &middot; Free</span>';
  }
  return `<span class="badge badge-paid">&#8377;${price}</span>`;
}

function renderBookCover(book, size = 'sm') {
  const color = escapeHtml(book.cover_color || '#1E3A5F');
  const cls = size === 'lg' ? 'book-cover lg' : 'book-cover';
  const img = book.cover_url ? `<img src="${escapeHtml(book.cover_url)}" alt="${escapeHtml(book.title)}" />` : '';
  return `
    <div class="${cls}" style="background-color:${color};">
      ${img}
      <div class="book-cover-inner">
        <div class="book-cover-genre">${escapeHtml(book.category_name || 'Open Edition')}</div>
        <div class="book-cover-title">${escapeHtml(book.title)}</div>
        <div class="book-cover-author">${escapeHtml(book.author)}</div>
      </div>
    </div>
  `;
}

async function downloadBookFile(bookId, fallbackTitle, format = 'raw') {
  const headers = {};
  const token = getToken();
  if (token) headers['Authorization'] = 'Bearer ' + token;
  const urlPath = format === 'pdf'
    ? `${API_BASE}/books/${bookId}/download?format=pdf`
    : `${API_BASE}/books/${bookId}/download`;

  const res = await fetch(urlPath, { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Unable to download ebook');
  }
  const blob = await res.blob();
  const disp = res.headers.get('Content-Disposition') || '';
  const match = disp.match(/filename="?([^"]+)"?/i);
  const ext = format === 'pdf' ? 'pdf' : 'txt';
  const filename = match ? match[1] : `${(fallbackTitle || 'ebook').replace(/\s+/g, '_')}.${ext}`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

function showMsg(id, text, type) {
  const el = document.getElementById(id);
  if (!el) return;
  el.className = 'msg ' + type;
  el.textContent = text;
  el.style.display = 'block';
}

function setSearchLoading(btnEl, gridEl, isLoading, label = 'Searching...', busyLabel = 'Search') {
  if (btnEl) {
    btnEl.disabled = isLoading;
    btnEl.innerHTML = isLoading
      ? `<span class="btn-spinner"></span> ${escapeHtml(label)}`
      : escapeHtml(busyLabel);
  }
  if (isLoading && gridEl) {
    const skel = `
      <div class="skeleton-card">
        <div style="display:flex;gap:14px;">
          <div class="skel-box" style="width:78px;height:112px;flex-shrink:0;"></div>
          <div style="flex:1;display:flex;flex-direction:column;gap:8px;">
            <div class="skel-box" style="height:12px;width:45%;"></div>
            <div class="skel-box" style="height:18px;width:85%;"></div>
            <div class="skel-box" style="height:13px;width:60%;"></div>
          </div>
        </div>
        <div class="skel-box" style="height:36px;width:100%;"></div>
      </div>
    `;
    gridEl.innerHTML = `
      <div style="grid-column:1/-1;" class="search-progress">
        <span class="dot-pulse"></span>
        <span>${escapeHtml(label)}</span>
      </div>
      ${skel}${skel}${skel}${skel}
    `;
  }
}

function attachSearchSuggest({ inputEl, menuEl, fetchSuggestions, onSelect }) {
  if (!inputEl || !menuEl) return;
  let timer = null;

  inputEl.addEventListener('input', () => {
    clearTimeout(timer);
    const q = inputEl.value.trim();
    if (q.length < 2) {
      menuEl.classList.remove('open');
      menuEl.innerHTML = '';
      return;
    }
    timer = setTimeout(async () => {
      try {
        const items = await fetchSuggestions(q);
        if (!items || !items.length || document.activeElement !== inputEl) {
          menuEl.classList.remove('open');
          return;
        }
        menuEl.innerHTML = items.map((item, idx) => `
          <div class="suggest-item" data-idx="${idx}">
            <div style="min-width:0;">
              <div class="suggest-title">${escapeHtml(item.title)}</div>
              <div class="suggest-sub">${escapeHtml(item.author)}</div>
            </div>
            <span class="suggest-meta">${escapeHtml(item.meta || '')}</span>
          </div>
        `).join('');
        menuEl.classList.add('open');

        menuEl.querySelectorAll('.suggest-item').forEach((row) => {
          row.addEventListener('mousedown', (e) => {
            e.preventDefault();
            const chosen = items[Number(row.dataset.idx)];
            menuEl.classList.remove('open');
            onSelect(chosen);
          });
        });
      } catch {
        menuEl.classList.remove('open');
      }
    }, 240);
  });

  inputEl.addEventListener('blur', () => {
    setTimeout(() => menuEl.classList.remove('open'), 150);
  });
}

/**
 * js/main.js - Catalog Home with full-length local library, live Project Gutenberg search,
 * Commercial Storefront, autocomplete suggestions across all 3 search bars, and loading animations.
 */
renderNav('home');

let activeCategory = '';
let gutenPage = 1;
let gutenLoaded = false;
let commPage = 1;
let commSubject = '';
let commLoaded = false;

function switchModeTab(mode) {
  document.querySelectorAll('#sourceTabs .mode-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.mode === mode);
  });
  document.getElementById('localView').style.display = mode === 'local' ? 'block' : 'none';
  document.getElementById('gutendexView').style.display = mode === 'gutendex' ? 'block' : 'none';
  document.getElementById('commercialView').style.display = mode === 'commercial' ? 'block' : 'none';

  if (mode === 'gutendex' && !gutenLoaded) {
    gutenLoaded = true;
    searchGutendex(1);
  }
  if (mode === 'commercial' && !commLoaded) {
    commLoaded = true;
    searchCommercial(1);
  }
}

document.getElementById('sourceTabs').addEventListener('click', (e) => {
  const tab = e.target.closest('.mode-tab');
  if (tab) switchModeTab(tab.dataset.mode);
});

async function loadCategories() {
  try {
    const { categories } = await api('/categories');
    const bar = document.getElementById('genreBar');
    categories.forEach((c) => {
      const btn = document.createElement('button');
      btn.className = 'chip';
      btn.dataset.cat = String(c.id);
      btn.textContent = `${c.name}${c.book_count ? ` (${c.book_count})` : ''}`;
      bar.appendChild(btn);
    });

    bar.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      bar.querySelectorAll('.chip').forEach((el) => el.classList.remove('active'));
      chip.classList.add('active');
      activeCategory = chip.dataset.cat || '';
      loadBooks();
    });
  } catch (e) {
    console.error('Failed to load categories', e);
  }
}

function renderRatingMeta(b) {
  const count = Number(b.review_count || 0);
  if (count > 0) {
    return `<span class="rating">&#9733; ${b.avg_rating} <span class="muted">(${count} review${count === 1 ? '' : 's'})</span></span>`;
  }
  const meta = [b.pages ? `${b.pages} pp.` : '', b.published_year || ''].filter(Boolean).join(' · ');
  return `<span class="muted" style="font-size:0.8rem;">${escapeHtml(meta || 'Library Edition')}</span>`;
}

function renderBookCard(b, showLatestReview = false) {
  const canOpenDirectly = b.has_access || Number(b.price || 0) <= 0;
  const readBtn = b.file_path
    ? `<a class="btn btn-sm ${canOpenDirectly ? '' : 'btn-soft'}" href="reader.html?id=${b.id}">${canOpenDirectly ? 'Read' : 'Sample'}</a>`
    : '';
  const reviewQuote = showLatestReview && b.latest_reviewer_name
    ? `<div style="font-size:0.78rem;padding:7px 9px;border-radius:7px;background:var(--primary-soft);color:var(--ink);">
         <strong style="color:var(--primary);">&#9733; ${b.latest_review_rating}/5 by ${escapeHtml(b.latest_reviewer_name)}</strong>${
           b.latest_review_comment
             ? `: &ldquo;${escapeHtml(b.latest_review_comment.slice(0, 80))}${b.latest_review_comment.length > 80 ? '...' : ''}&rdquo;`
             : ''
         }
       </div>`
    : '';

  return `
    <article class="book-card">
      <div class="book-card-top">
        ${renderBookCover(b, 'sm')}
        <div class="book-info">
          <div class="book-cat">${escapeHtml(b.category_name || 'General')}</div>
          <h3><a href="book.html?id=${b.id}" style="color:inherit;">${escapeHtml(b.title)}</a></h3>
          <div class="author">${escapeHtml(b.author)}</div>
          <div style="margin-top:8px;">${formatPriceBadge(b)}</div>
        </div>
      </div>
      <div class="desc">${escapeHtml((b.description || '').slice(0, 115))}${(b.description || '').length > 115 ? '...' : ''}</div>
      ${reviewQuote}
      <div class="meta">
        ${renderRatingMeta(b)}
        <div style="display:flex;gap:6px;">
          ${readBtn}
          <a class="btn btn-outline btn-sm" href="book.html?id=${b.id}">Details</a>
        </div>
      </div>
    </article>
  `;
}

async function loadRecommendations() {
  try {
    const data = await api('/recommendations');
    if (!data.books || !data.books.length) return;
    document.getElementById('recSection').style.display = 'block';
    if (data.hasCommunityReviews) {
      document.getElementById('recHeading').textContent = 'Recommended · Recently Reviewed';
      document.getElementById('recSub').textContent = 'Live reader reviews & personalized picks';
    } else {
      document.getElementById('recHeading').textContent = data.personalized ? 'Recommended for You' : 'Featured Editions';
      document.getElementById('recSub').textContent = data.personalized
        ? 'Matched to your reading shelf'
        : 'Full-length classics & open editions';
    }
    document.getElementById('recContainer').innerHTML = data.books.map((b) => renderBookCard(b, true)).join('');
  } catch (e) {
    console.error('Recommendations error', e);
  }
}

// Real-time refresh when reviews are posted in another tab or window, plus periodic background sync
window.addEventListener('storage', (e) => {
  if (e.key === 'kg_review_ping') {
    loadRecommendations();
    loadBooks();
  }
});
window.addEventListener('focus', () => loadRecommendations());
setInterval(() => {
  if (!document.hidden) loadRecommendations();
}, 12000);

async function loadBooks() {
  const container = document.getElementById('booksContainer');
  const btn = document.getElementById('searchBtn');
  const search = document.getElementById('searchInput').value.trim();
  const pricing = document.getElementById('pricingFilter').value;
  const sort = document.getElementById('sortFilter').value;

  setSearchLoading(btn, container, true, search ? `Searching KitabGhar for "${search}"...` : 'Loading library...', 'Search');

  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (activeCategory) params.set('category', activeCategory);
  if (pricing) params.set('pricing', pricing);
  if (sort) params.set('sort', sort);

  try {
    const { books } = await api('/books?' + params.toString());
    document.getElementById('catalogCount').textContent = `${books.length} edition${books.length === 1 ? '' : 's'} shown`;

    if (!books.length) {
      const escapedQ = escapeHtml(search);
      container.innerHTML = `
        <div class="empty">
          <p style="margin-bottom:14px;">No matching books found in KitabGhar&rsquo;s local shelf${search ? ` for &ldquo;<strong>${escapedQ}</strong>&rdquo;` : ''}.</p>
          ${search ? `
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
              <button class="btn btn-sm" onclick="jumpToExternal('gutendex')">Search &ldquo;${escapedQ}&rdquo; in Global Open-Source</button>
              <button class="btn btn-outline btn-sm" onclick="jumpToExternal('commercial')">Search &ldquo;${escapedQ}&rdquo; in Commercial Store</button>
            </div>
          ` : ''}
        </div>
      `;
      return;
    }
    container.innerHTML = books.map(renderBookCard).join('');
  } catch (e) {
    container.innerHTML = `<div class="empty">Error loading books: ${escapeHtml(e.message)}</div>`;
  } finally {
    setSearchLoading(btn, null, false, '', 'Search');
  }
}

function jumpToExternal(targetMode) {
  const q = document.getElementById('searchInput').value.trim();
  if (targetMode === 'gutendex') {
    gutenLoaded = true;
    switchModeTab('gutendex');
    document.getElementById('gutenSearchInput').value = q;
    searchGutendex(1);
  } else {
    commLoaded = true;
    switchModeTab('commercial');
    document.getElementById('commSearchInput').value = q;
    searchCommercial(1);
  }
}

// Live Project Gutenberg Open-Source Archive (with direct search + pagination)
async function searchGutendex(page = 1) {
  gutenPage = page;
  const container = document.getElementById('gutenContainer');
  const pager = document.getElementById('gutenPager');
  const btn = document.getElementById('gutenSearchBtn');
  const q = document.getElementById('gutenSearchInput').value.trim();
  const topic = document.getElementById('gutenTopic').value;

  pager.innerHTML = '';
  setSearchLoading(
    btn,
    container,
    true,
    q ? `Searching Project Gutenberg for "${q}"...` : 'Fetching public-domain catalog...',
    'Search Open-Source'
  );

  const params = new URLSearchParams({ page: String(page) });
  if (q) params.set('q', q);
  if (topic) params.set('topic', topic);

  try {
    const data = await api('/discover/open-source?' + params.toString());
    document.getElementById('gutenCount').textContent =
      `Page ${data.page} · ${(data.total || 0).toLocaleString()} public-domain titles (${data.source})`;

    if (!data.books.length) {
      container.innerHTML = '<div class="empty">No Project Gutenberg matches found for that search. Try fewer keywords or an author name.</div>';
      return;
    }

    container.innerHTML = data.books.map((b) => `
      <article class="book-card">
        <div class="book-card-top">
          ${renderBookCover({ title: b.title, author: b.author, category_name: 'Gutenberg', cover_url: b.cover_url, cover_color: '#0F5C54' }, 'sm')}
          <div class="book-info">
            <div class="book-cat">Open Source &middot; #${b.gutenberg_id}</div>
            <h3>${escapeHtml(b.title)}</h3>
            <div class="author">${escapeHtml(b.author)}</div>
            <div style="margin-top:8px;"><span class="badge badge-free">Free &middot; Public Domain</span></div>
          </div>
        </div>
        <div class="desc">${escapeHtml((b.subjects || []).join(' • ') || 'Full unabridged public-domain text ready to read.')}</div>
        <div class="meta">
          <span class="muted">${(b.download_count || 0).toLocaleString()} reads</span>
          <div style="display:flex;gap:6px;">
            <a class="btn btn-sm" href="reader.html?gutenberg=${b.gutenberg_id}">Read Live</a>
            ${
              b.local_book_id
                ? `<a class="btn btn-outline btn-sm" href="book.html?id=${b.local_book_id}">Saved</a>`
                : `<button class="btn btn-outline btn-sm import-guten-btn" data-gid="${b.gutenberg_id}">Save</button>`
            }
          </div>
        </div>
      </article>
    `).join('');

    container.querySelectorAll('.import-guten-btn').forEach((saveBtn) => {
      saveBtn.addEventListener('click', async () => {
        if (!getUser()) {
          window.location.href = 'login.html?next=index.html';
          return;
        }
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';
        try {
          const res = await api('/discover/open-source/import', {
            method: 'POST',
            body: JSON.stringify({ gutenberg_id: Number(saveBtn.dataset.gid) })
          });
          showMsg('gutenMsg', res.message, 'success');
          saveBtn.outerHTML = `<a class="btn btn-outline btn-sm" href="book.html?id=${res.bookId}">Open Book</a>`;
          loadBooks();
        } catch (err) {
          showMsg('gutenMsg', err.message, 'error');
          saveBtn.disabled = false;
          saveBtn.textContent = 'Save';
        }
      });
    });

    pager.innerHTML = `
      <button class="btn btn-outline btn-sm" id="gutenPrevBtn" ${gutenPage <= 1 ? 'disabled' : ''}>&larr; Previous</button>
      <span class="muted">Page ${gutenPage}</span>
      <button class="btn btn-outline btn-sm" id="gutenNextBtn" ${!data.hasNext ? 'disabled' : ''}>Next Page &rarr;</button>
    `;
    document.getElementById('gutenPrevBtn').addEventListener('click', () => { searchGutendex(gutenPage - 1); window.scrollTo(0, 0); });
    document.getElementById('gutenNextBtn').addEventListener('click', () => { searchGutendex(gutenPage + 1); window.scrollTo(0, 0); });
  } catch (err) {
    container.innerHTML = `<div class="empty">${escapeHtml(err.message)}</div>`;
  } finally {
    setSearchLoading(btn, null, false, '', 'Search Open-Source');
  }
}

// Commercial Bookstore (Open Library API with genres & pagination)
document.getElementById('commGenreBar').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  document.querySelectorAll('#commGenreBar .chip').forEach((c) => c.classList.remove('active'));
  chip.classList.add('active');
  commSubject = chip.dataset.subject || '';
  searchCommercial(1);
});

async function searchCommercial(page = 1) {
  commPage = page;
  const container = document.getElementById('commContainer');
  const pager = document.getElementById('commPager');
  const btn = document.getElementById('commSearchBtn');
  const q = document.getElementById('commSearchInput').value.trim();

  pager.innerHTML = '';
  setSearchLoading(
    btn,
    container,
    true,
    q ? `Searching Commercial Store for "${q}"...` : 'Loading storefront catalog...',
    'Search Storefront'
  );

  const params = new URLSearchParams({ page: String(page) });
  if (q) params.set('q', q);
  if (commSubject) params.set('subject', commSubject);

  try {
    const data = await api('/discover/commercial?' + params.toString());
    document.getElementById('commCount').textContent =
      `Page ${data.page} · ${(data.total || 0).toLocaleString()} titles found`;

    if (!data.books.length) {
      container.innerHTML = '<div class="empty">No commercial editions found for that query.</div>';
      return;
    }

    const user = getUser();
    const canList = user && (user.role === 'admin' || user.role === 'author');

    container.innerHTML = data.books.map((b, idx) => `
      <article class="book-card">
        <div class="book-card-top">
          ${renderBookCover({ title: b.title, author: b.author, category_name: b.publisher, cover_url: b.cover_url, cover_color: '#1E3A5F' }, 'sm')}
          <div class="book-info">
            <div class="book-cat">${escapeHtml(b.publisher)}</div>
            <h3>${escapeHtml(b.title)}</h3>
            <div class="author">${escapeHtml(b.author)}</div>
            <div style="margin-top:8px;"><span class="badge badge-paid">Store &#8377;${b.suggested_price}</span></div>
          </div>
        </div>
        <div class="desc">Published ${escapeHtml(b.published_year || 'Recent')} &bull; ~${b.pages} pages. ${escapeHtml((b.subjects || []).join(' • '))}</div>
        <div class="meta">
          <a href="${escapeHtml(b.amazon_search_url)}" target="_blank" rel="noopener">Amazon Store &nearr;</a>
          <div style="display:flex;gap:6px;">
            <a class="btn btn-outline btn-sm" href="${escapeHtml(b.openlibrary_url)}" target="_blank" rel="noopener">Info</a>
            ${
              b.local_book_id
                ? `<a class="btn btn-sm" href="book.html?id=${b.local_book_id}">In Store</a>`
                : canList
                  ? `<button class="btn btn-sm list-comm-btn" data-idx="${idx}">List in Store</button>`
                  : ''
            }
          </div>
        </div>
      </article>
    `).join('');

    container.querySelectorAll('.list-comm-btn').forEach((listBtn) => {
      listBtn.addEventListener('click', async () => {
        const b = data.books[Number(listBtn.dataset.idx)];
        listBtn.disabled = true;
        listBtn.textContent = 'Listing...';
        try {
          const res = await api('/discover/commercial/import', {
            method: 'POST',
            body: JSON.stringify({
              external_id: b.external_id,
              title: b.title,
              author: b.author,
              published_year: b.published_year,
              pages: b.pages,
              cover_url: b.cover_url,
              price: b.suggested_price,
              external_url: b.openlibrary_url,
              description: `Commercial storefront edition by ${b.author} (${b.publisher}).`
            })
          });
          showMsg('commMsg', res.message, 'success');
          listBtn.outerHTML = `<a class="btn btn-sm" href="book.html?id=${res.bookId}">View Listing</a>`;
          loadBooks();
        } catch (err) {
          showMsg('commMsg', err.message, 'error');
          listBtn.disabled = false;
          listBtn.textContent = 'List in Store';
        }
      });
    });

    pager.innerHTML = `
      <button class="btn btn-outline btn-sm" id="commPrevBtn" ${commPage <= 1 ? 'disabled' : ''}>&larr; Previous</button>
      <span class="muted">Page ${commPage}</span>
      <button class="btn btn-outline btn-sm" id="commNextBtn" ${!data.hasNext ? 'disabled' : ''}>Next Page &rarr;</button>
    `;
    document.getElementById('commPrevBtn').addEventListener('click', () => { searchCommercial(commPage - 1); window.scrollTo(0, 0); });
    document.getElementById('commNextBtn').addEventListener('click', () => { searchCommercial(commPage + 1); window.scrollTo(0, 0); });
  } catch (err) {
    container.innerHTML = `<div class="empty">${escapeHtml(err.message)}</div>`;
  } finally {
    setSearchLoading(btn, null, false, '', 'Search Storefront');
  }
}

// Wire up Search buttons + Enter keys + Autocomplete suggestions for all 3 sections
document.getElementById('searchBtn').addEventListener('click', () => {
  if (document.getElementById('searchInput').value.trim()) {
    activeCategory = '';
    document.querySelectorAll('#genreBar .chip').forEach((el) => el.classList.toggle('active', el.dataset.cat === ''));
  }
  loadBooks();
});
document.getElementById('searchInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    if (e.target.value.trim()) {
      activeCategory = '';
      document.querySelectorAll('#genreBar .chip').forEach((el) => el.classList.toggle('active', el.dataset.cat === ''));
    }
    loadBooks();
  }
});
document.getElementById('pricingFilter').addEventListener('change', loadBooks);
document.getElementById('sortFilter').addEventListener('change', loadBooks);

document.getElementById('gutenSearchBtn').addEventListener('click', () => searchGutendex(1));
document.getElementById('gutenSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') searchGutendex(1); });
document.getElementById('gutenTopic').addEventListener('change', () => searchGutendex(1));

document.getElementById('commSearchBtn').addEventListener('click', () => searchCommercial(1));
document.getElementById('commSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') searchCommercial(1); });

attachSearchSuggest({
  inputEl: document.getElementById('searchInput'),
  menuEl: document.getElementById('localSuggestMenu'),
  fetchSuggestions: async (q) => {
    const { suggestions } = await api('/books/suggest?q=' + encodeURIComponent(q));
    return suggestions.map((s) => ({
      id: s.id,
      title: s.title,
      author: s.author,
      meta: `${s.category_name || 'Book'} · ${Number(s.price) > 0 ? '₹' + s.price : 'Free'}`
    }));
  },
  onSelect: (item) => { window.location.href = `book.html?id=${item.id}`; }
});

attachSearchSuggest({
  inputEl: document.getElementById('gutenSearchInput'),
  menuEl: document.getElementById('gutenSuggestMenu'),
  fetchSuggestions: async (q) => {
    const { suggestions } = await api('/discover/suggest?mode=gutendex&q=' + encodeURIComponent(q));
    return suggestions;
  },
  onSelect: (item) => {
    document.getElementById('gutenSearchInput').value = item.title;
    searchGutendex(1);
  }
});

attachSearchSuggest({
  inputEl: document.getElementById('commSearchInput'),
  menuEl: document.getElementById('commSuggestMenu'),
  fetchSuggestions: async (q) => {
    const { suggestions } = await api('/discover/suggest?mode=commercial&q=' + encodeURIComponent(q));
    return suggestions;
  },
  onSelect: (item) => {
    document.getElementById('commSearchInput').value = item.title;
    searchCommercial(1);
  }
});

loadCategories();
loadRecommendations();
loadBooks();

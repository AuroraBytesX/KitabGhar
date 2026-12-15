/**
 * js/anime.js - Dedicated Anime, Light Novels & Fan-Fiction hub + paginated AniList discovery.
 */
renderNav('anime');

let currentFilter = 'all';
let aniPage = 1;

document.getElementById('animeFilterBar').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  document.querySelectorAll('#animeFilterBar .chip').forEach((c) => c.classList.remove('active'));
  chip.classList.add('active');
  currentFilter = chip.dataset.filter;
  loadLocalAnimeAndFanFic();
});

async function loadLocalAnimeAndFanFic() {
  const grid = document.getElementById('localAnimeGrid');
  grid.innerHTML = '<div class="empty">Loading stories...</div>';
  try {
    const { books } = await api('/books');
    const targetCats = currentFilter === 'all' ? [9, 10] : [Number(currentFilter)];
    const filtered = books.filter((b) => targetCats.includes(Number(b.category_id)));
    document.getElementById('localAnimeCount').textContent = `${filtered.length} stor${filtered.length === 1 ? 'y' : 'ies'}`;

    if (!filtered.length) {
      grid.innerHTML = '<div class="empty">No stories in this shelf yet. Authors can publish directly in Author Studio!</div>';
      return;
    }

    grid.innerHTML = filtered.map((b) => {
      const canOpen = b.has_access || Number(b.price || 0) <= 0;
      const ratingText = Number(b.review_count || 0) > 0
        ? `<span class="rating">&#9733; ${b.avg_rating} (${b.review_count})</span>`
        : `<span class="muted" style="font-size:0.8rem;">${b.pages ? b.pages + ' pp.' : 'Author Edition'}</span>`;
      return `
        <article class="book-card">
          <div class="book-card-top">
            ${renderBookCover(b, 'sm')}
            <div class="book-info">
              <div class="book-cat">${escapeHtml(b.category_name)}</div>
              <h3><a href="book.html?id=${b.id}" style="color:inherit;">${escapeHtml(b.title)}</a></h3>
              <div class="author">${escapeHtml(b.author)}</div>
              <div style="margin-top:8px;">${formatPriceBadge(b)}</div>
            </div>
          </div>
          <div class="desc">${escapeHtml((b.description || '').slice(0, 120))}${(b.description || '').length > 120 ? '...' : ''}</div>
          <div class="meta">
            ${ratingText}
            <div style="display:flex;gap:6px;">
              <a class="btn btn-sm ${canOpen ? '' : 'btn-soft'}" href="reader.html?id=${b.id}">${canOpen ? 'Read Now' : 'Sample'}</a>
              <a class="btn btn-outline btn-sm" href="book.html?id=${b.id}">Details</a>
            </div>
          </div>
        </article>
      `;
    }).join('');
  } catch (err) {
    grid.innerHTML = `<div class="empty">${escapeHtml(err.message)}</div>`;
  }
}

async function searchAniList(page = 1) {
  aniPage = page;
  const grid = document.getElementById('aniGrid');
  const pager = document.getElementById('aniPager');
  const btn = document.getElementById('aniSearchBtn');
  const q = document.getElementById('aniSearchInput').value.trim();
  const format = document.getElementById('aniFormat').value;
  const genre = document.getElementById('aniGenre').value;

  pager.innerHTML = '';
  setSearchLoading(
    btn,
    grid,
    true,
    q ? `Searching AniList for "${q}"...` : 'Loading Manga & Light Novels...',
    'Explore'
  );

  const params = new URLSearchParams({ page: String(page) });
  if (q) params.set('q', q);
  if (format) params.set('format', format);
  if (genre) params.set('genre', genre);

  try {
    const data = await api('/discover/anime?' + params.toString());
    document.getElementById('aniCount').textContent = `Page ${data.page} · Live AniList Public GraphQL`;

    if (!data.items || !data.items.length) {
      grid.innerHTML = '<div class="empty">No matching titles found on AniList.</div>';
      return;
    }

    grid.innerHTML = data.items.map((m) => `
      <article class="book-card">
        <div class="book-card-top">
          ${renderBookCover({ title: m.title, author: m.format, category_name: m.genres[0] || 'Manga', cover_url: m.cover_url, cover_color: '#881337' }, 'sm')}
          <div class="book-info">
            <div class="book-cat">${escapeHtml(m.format)} &bull; ${escapeHtml(m.genres.join(', '))}</div>
            <h3>${escapeHtml(m.title)}</h3>
            <div class="author">${m.volumes ? m.volumes + ' Vols' : ''}${m.chapters ? ' · ' + m.chapters + ' Ch.' : ''}</div>
            <div style="margin-top:8px;"><span class="badge badge-owned">AniList Score ${escapeHtml(m.score)}/10</span></div>
          </div>
        </div>
        <div class="desc">${escapeHtml(m.description || 'Explore series details on AniList.')}</div>
        <div class="meta">
          <span class="muted">AniList #${m.anilist_id}</span>
          <a class="btn btn-outline btn-sm" href="${escapeHtml(m.site_url)}" target="_blank" rel="noopener">View on AniList &nearr;</a>
        </div>
      </article>
    `).join('');

    pager.innerHTML = `
      <button class="btn btn-outline btn-sm" id="aniPrevBtn" ${aniPage <= 1 ? 'disabled' : ''}>&larr; Previous</button>
      <span class="muted">Page ${aniPage}</span>
      <button class="btn btn-outline btn-sm" id="aniNextBtn" ${!data.hasNext ? 'disabled' : ''}>Next Page &rarr;</button>
    `;
    document.getElementById('aniPrevBtn').addEventListener('click', () => { searchAniList(aniPage - 1); window.scrollTo(0, 420); });
    document.getElementById('aniNextBtn').addEventListener('click', () => { searchAniList(aniPage + 1); window.scrollTo(0, 420); });
  } catch (err) {
    grid.innerHTML = `<div class="empty">${escapeHtml(err.message)}</div>`;
  } finally {
    setSearchLoading(btn, null, false, '', 'Explore');
  }
}

document.getElementById('aniSearchBtn').addEventListener('click', () => searchAniList(1));
document.getElementById('aniSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') searchAniList(1); });
document.getElementById('aniFormat').addEventListener('change', () => searchAniList(1));
document.getElementById('aniGenre').addEventListener('change', () => searchAniList(1));

attachSearchSuggest({
  inputEl: document.getElementById('aniSearchInput'),
  menuEl: document.getElementById('aniSuggestMenu'),
  fetchSuggestions: async (q) => {
    const { suggestions } = await api('/discover/suggest?mode=anime&q=' + encodeURIComponent(q));
    return suggestions;
  },
  onSelect: (item) => {
    document.getElementById('aniSearchInput').value = item.title;
    searchAniList(1);
  }
});

loadLocalAnimeAndFanFic();
searchAniList(1);

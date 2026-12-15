/**
 * js/reader.js - Distraction-free Ebook Reader supporting local books (?id=),
 * live Project Gutenberg streaming (?gutenberg=), PDF download, themes, and chapter-end author reviews.
 */
const params = new URLSearchParams(window.location.search);
const bookId = params.get('id');
const gutenbergId = params.get('gutenberg');

let readerData = null;
let currentChapter = 0;
let fontSize = 18;

// Sync global theme toggle icon and initial reader theme
applyTheme(getTheme());
if (getTheme() === 'dark') {
  document.getElementById('themeSelect').value = 'night';
}

if (!bookId && !gutenbergId) {
  document.getElementById('readerSurface').innerHTML = '<div class="empty">No book selected. <a href="index.html">Return to Catalog</a></div>';
} else {
  document.getElementById('backToBook').href = gutenbergId ? 'index.html' : `book.html?id=${bookId}`;
  initReader();
}

async function initReader() {
  try {
    const endpoint = gutenbergId
      ? `/discover/open-source/${gutenbergId}/read`
      : `/books/${bookId}/read`;

    readerData = await api(endpoint);
    document.getElementById('readerTitle').textContent = readerData.book.title;
    document.getElementById('readerAuthor').textContent = `${readerData.book.author} · ${readerData.format}`;
    document.title = `Reading: ${readerData.book.title} - KitabGhar`;

    // Show PDF download button if user has full access
    if (readerData.fullAccess) {
      const pdfBtn = document.getElementById('downloadPdfBtn');
      pdfBtn.style.display = 'inline-flex';
      pdfBtn.addEventListener('click', handlePdfDownload);
    }

    if (bookId && getUser()) {
      document.getElementById('bookmarkBtn').style.display = 'inline-flex';
      try {
        const detail = await api(`/books/${bookId}`);
        if (detail.book && detail.book.last_chapter < readerData.chapters.length) {
          currentChapter = detail.book.last_chapter || 0;
        }
      } catch {}
    }

    if (readerData.fileUrl && readerData.format === 'PDF') {
      document.getElementById('chapterSelect').style.display = 'none';
      document.getElementById('readerSurface').innerHTML = `
        <div class="panel" style="padding:12px;">
          <iframe src="${readerData.fileUrl}" style="width:100%;height:78vh;border:none;border-radius:8px;" title="PDF Reader"></iframe>
        </div>
      `;
      return;
    }

    const select = document.getElementById('chapterSelect');
    select.innerHTML = '';
    readerData.chapters.forEach((ch, idx) => {
      const opt = document.createElement('option');
      opt.value = idx;
      opt.textContent = ch.title;
      select.appendChild(opt);
    });

    select.addEventListener('change', (e) => {
      currentChapter = Number(e.target.value);
      renderChapter();
    });

    renderChapter();
  } catch (err) {
    document.getElementById('readerSurface').innerHTML = `<div class="empty">${escapeHtml(err.message)}</div>`;
  }
}

async function handlePdfDownload() {
  const btn = document.getElementById('downloadPdfBtn');
  btn.disabled = true;
  btn.textContent = 'Building PDF...';
  try {
    if (bookId) {
      await downloadBookFile(bookId, readerData.book.title, 'pdf');
    } else if (gutenbergId) {
      const res = await fetch(`${API_BASE}/discover/open-source/${gutenbergId}/download?format=pdf`);
      if (!res.ok) throw new Error('Unable to generate PDF');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${readerData.book.title.replace(/[^a-z0-9-_ ]/gi, '').trim().replace(/\s+/g, '_') || 'ebook'}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }
  } catch (err) {
    alert(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Download PDF';
  }
}

function renderChapter() {
  const surface = document.getElementById('readerSurface');
  const ch = readerData.chapters[currentChapter];
  if (!ch) {
    surface.innerHTML = '<div class="empty">No readable text found in this file.</div>';
    return;
  }

  document.getElementById('chapterSelect').value = String(currentChapter);

  const paragraphs = ch.content
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`)
    .join('');

  const paywallHtml = readerData.previewOnly && bookId
    ? `
      <div class="paywall-box">
        <span class="badge badge-paid" style="margin-bottom:10px;">Free Preview Ended (Chapter 1 of ${readerData.totalChapters})</span>
        <h3 style="font-family:var(--serif);font-size:1.35rem;margin-bottom:8px;">Unlock Full Edition &middot; &#8377;${readerData.book.price}</h3>
        <p class="muted" style="margin-bottom:16px;">Complete Demo Checkout on the book page to unlock all ${readerData.totalChapters} chapters and download this edition as PDF.</p>
        <a class="btn" href="book.html?id=${readerData.book.id}">Unlock via Demo Checkout</a>
      </div>
    `
    : '';

  const isFinalChapter = currentChapter + 1 >= readerData.chapters.length && !readerData.previewOnly;
  const isAuthorOriginal = bookId && readerData.book.source_type === 'local';
  let endReviewHtml = '';

  if (isFinalChapter && isAuthorOriginal) {
    const loggedIn = Boolean(getUser());
    endReviewHtml = `
      <div class="panel" style="margin-top:36px;">
        <h3 style="font-family:var(--serif);margin-bottom:6px;">Finished Reading? Review This Author&rsquo;s Book</h3>
        <p class="muted" style="font-size:0.86rem;margin-bottom:14px;">Share your feedback on &ldquo;${escapeHtml(readerData.book.title)}&rdquo; directly with the author and community.</p>
        ${
          loggedIn
            ? `<div id="readerReviewMsg" class="msg"></div>
               <form id="readerReviewForm">
                 <div class="form-group">
                   <label for="readerRating">Rating (1-5)</label>
                   <select id="readerRating">
                     <option value="5">5 - Excellent</option>
                     <option value="4">4 - Good</option>
                     <option value="3">3 - Average</option>
                     <option value="2">2 - Fair</option>
                     <option value="1">1 - Needs Work</option>
                   </select>
                 </div>
                 <div class="form-group">
                   <label for="readerComment">Your Comment</label>
                   <textarea id="readerComment" placeholder="What did you think of this story or guide?"></textarea>
                 </div>
                 <button type="submit" class="btn">Post Review</button>
               </form>`
            : `<a class="btn btn-soft" href="login.html?role=user&next=${encodeURIComponent('reader.html?id=' + bookId)}">Sign In as Reader to Leave a Review</a>`
        }
      </div>
    `;
  }

  const prevBtn = currentChapter > 0
    ? `<button class="btn btn-outline" id="prevChBtn">&larr; Previous Chapter</button>`
    : '<span></span>';
  const nextBtn = currentChapter + 1 < readerData.chapters.length
    ? `<button class="btn" id="nextChBtn">Next Chapter &rarr;</button>`
    : '<span class="muted">End of book</span>';

  surface.innerHTML = `
    <article>
      <div class="muted" style="font-size:0.82rem;margin-bottom:8px;">
        Chapter ${currentChapter + 1} of ${readerData.totalChapters}
      </div>
      <h1 class="reader-chapter-title">${escapeHtml(ch.title)}</h1>
      <div class="reader-prose" style="font-size:${fontSize}px;">${paragraphs}</div>
      ${paywallHtml}
      ${endReviewHtml}
      <div class="reader-nav">
        ${prevBtn}
        ${nextBtn}
      </div>
    </article>
  `;

  const prevEl = document.getElementById('prevChBtn');
  if (prevEl) prevEl.addEventListener('click', () => { currentChapter--; renderChapter(); window.scrollTo(0, 0); });
  const nextEl = document.getElementById('nextChBtn');
  if (nextEl) nextEl.addEventListener('click', () => { currentChapter++; renderChapter(); window.scrollTo(0, 0); });

  const reviewForm = document.getElementById('readerReviewForm');
  if (reviewForm) {
    reviewForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api(`/books/${bookId}/reviews`, {
          method: 'POST',
          body: JSON.stringify({
            rating: Number(document.getElementById('readerRating').value),
            comment: document.getElementById('readerComment').value.trim()
          })
        });
        showMsg('readerReviewMsg', res.message + ' Thank you for reviewing!', 'success');
      } catch (err) {
        showMsg('readerReviewMsg', err.message, 'error');
      }
    });
  }

  syncProgress();
}

async function syncProgress() {
  if (!bookId || !getUser() || !readerData) return;
  const pct = Math.round(((currentChapter + 1) / Math.max(1, readerData.totalChapters)) * 100);
  try {
    await api(`/library/${bookId}`, {
      method: 'POST',
      body: JSON.stringify({ progress_percent: pct, last_chapter: currentChapter, is_saved: 1 })
    });
  } catch {}
}

document.getElementById('fontInc').addEventListener('click', () => {
  fontSize = Math.min(26, fontSize + 2);
  const prose = document.querySelector('.reader-prose');
  if (prose) prose.style.fontSize = fontSize + 'px';
});

document.getElementById('fontDec').addEventListener('click', () => {
  fontSize = Math.max(14, fontSize - 2);
  const prose = document.querySelector('.reader-prose');
  if (prose) prose.style.fontSize = fontSize + 'px';
});

document.getElementById('themeSelect').addEventListener('change', (e) => {
  const val = e.target.value;
  document.body.className = 'reader-body' + (val !== 'paper' ? ` theme-${val}` : '');
});

document.getElementById('bookmarkBtn').addEventListener('click', async () => {
  await syncProgress();
  const btn = document.getElementById('bookmarkBtn');
  btn.textContent = 'Progress Saved';
  setTimeout(() => { btn.textContent = 'Save Progress'; }, 1500);
});

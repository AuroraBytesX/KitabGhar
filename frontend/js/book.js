/**
 * js/book.js - Book detail, crystal-clear Guest-to-Reader Checkout, instant receipt + unlock,
 * Library save toggle, download, and reviews.
 */
renderNav('home');

const params = new URLSearchParams(window.location.search);
const bookId = params.get('id');
const autoCheckout = params.get('checkout') === '1';
let currentBook = null;
let selectedPayMethod = 'demo_upi';

if (!bookId) {
  document.getElementById('bookDetail').innerHTML = '<div class="panel">No book selected. <a href="index.html">Go back</a></div>';
} else {
  loadBook();
  loadReviews();
}

async function loadBook() {
  const container = document.getElementById('bookDetail');
  try {
    const { book } = await api('/books/' + bookId);
    currentBook = book;

    const hasFile = Boolean(book.file_path);
    const isFree = Number(book.price || 0) <= 0;
    const canReadFull = book.has_access;
    const ext = book.file_path ? book.file_path.split('.').pop().toLowerCase() : '';
    const isAuthorOriginal = !book.source_type || book.source_type === 'local';

    let actionButtons = '';
    if (hasFile) {
      if (canReadFull) {
        actionButtons += `<a class="btn" href="reader.html?id=${book.id}">Open in Reader</a>`;
        actionButtons += `<button class="btn btn-outline" id="downloadPdfBtn">Download PDF</button>`;
        if (ext === 'txt' || ext === 'md') {
          actionButtons += `<button class="btn btn-outline" id="downloadRawBtn">Download TXT</button>`;
        }
      } else {
        actionButtons += `<button class="btn" id="buyBtn">Buy Full Edition &middot; &#8377;${book.price}</button>`;
        actionButtons += `<a class="btn btn-soft" href="reader.html?id=${book.id}">Read Free Sample (Ch. 1)</a>`;
      }
    } else {
      actionButtons += `<span class="muted">No digital file attached yet.</span>`;
    }

    if (getUser()) {
      actionButtons += `<button class="btn btn-outline" id="saveShelfBtn">${book.is_saved ? 'Saved in Library' : 'Save to Library'}</button>`;
    } else if (isFree) {
      actionButtons += `<a class="btn btn-outline" href="login.html?role=user&next=${encodeURIComponent('book.html?id=' + book.id)}">Sign In to Save</a>`;
    }

    const receiptNote = book.purchase
      ? `<div class="msg success" style="display:block;margin-top:14px;">Owned &middot; Receipt Ref: <strong>${escapeHtml(book.purchase.transaction_ref)}</strong> (${escapeHtml(book.purchase.payment_method)})</div>`
      : '';

    const extLink = book.external_url
      ? `<li><span class="muted">External Source</span><a href="${escapeHtml(book.external_url)}" target="_blank" rel="noopener">View Original &nearr;</a></li>`
      : '';

    const ratingLine = `
      <p style="margin-top:8px;">
        <span class="rating">${book.review_count ? '&#9733; ' + book.avg_rating : 'Open for Reviews'}</span>
        <span class="muted">(${book.review_count || 0} review${Number(book.review_count || 0) === 1 ? '' : 's'})</span>
      </p>`;

    // Show reviews panel for all books in the library
    const reviewsPanel = document.getElementById('reviewsPanel');
    if (reviewsPanel) {
      reviewsPanel.style.display = 'block';
    }

    container.innerHTML = `
      <div class="panel">
        <div class="detail-hero">
          ${renderBookCover(book, 'lg')}
          <div style="flex:1;min-width:240px;">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px;">
              <span class="badge badge-owned">${escapeHtml(book.category_name || 'General')}</span>
              ${formatPriceBadge(book)}
            </div>
            <h2>${escapeHtml(book.title)}</h2>
            <p class="muted">by ${escapeHtml(book.author)} &bull; Published via ${escapeHtml(book.uploader_name || 'KitabGhar Open Press')}</p>
            ${ratingLine}
            <div class="desc">${escapeHtml(book.description || 'No description provided.')}</div>
            <div class="detail-actions">${actionButtons}</div>
            ${receiptNote}
          </div>
        </div>
      </div>

      <div class="panel">
        <h3>Edition Details</h3>
        <ul class="info-list">
          <li><span class="muted">Genre</span><strong>${escapeHtml(book.category_name || 'N/A')}</strong></li>
          <li><span class="muted">Author</span><strong>${escapeHtml(book.author)}</strong></li>
          <li><span class="muted">License</span><strong>${book.is_open_source ? 'Open Source (CC-BY)' : 'Commercial Edition'}</strong></li>
          <li><span class="muted">Price</span><strong>${isFree ? 'Free' : '&#8377;' + book.price}</strong></li>
          <li><span class="muted">Year</span><strong>${escapeHtml(book.published_year || '2026')}</strong></li>
          <li><span class="muted">Pages</span><strong>${book.pages ? book.pages + ' pp.' : 'Digital'}</strong></li>
          <li><span class="muted">Format</span><strong>${book.file_path ? escapeHtml(book.file_path.split('.').pop().toUpperCase()) : 'N/A'}</strong></li>
          ${extLink}
        </ul>
      </div>
    `;
    document.title = `${book.title} - KitabGhar`;

    bindDetailActions();
    if (autoCheckout && getUser() && !canReadFull) {
      openCheckoutModal();
    }
  } catch (e) {
    container.innerHTML = `<div class="panel">Error: ${escapeHtml(e.message)}</div>`;
  }
}

function bindDetailActions() {
  const pdfBtn = document.getElementById('downloadPdfBtn');
  if (pdfBtn) {
    pdfBtn.addEventListener('click', async () => {
      pdfBtn.disabled = true;
      pdfBtn.textContent = 'Generating PDF...';
      try {
        await downloadBookFile(currentBook.id, currentBook.title, 'pdf');
      } catch (err) {
        showMsg('actionMsg', err.message, 'error');
      } finally {
        pdfBtn.disabled = false;
        pdfBtn.textContent = 'Download PDF';
      }
    });
  }

  const rawBtn = document.getElementById('downloadRawBtn');
  if (rawBtn) {
    rawBtn.addEventListener('click', async () => {
      try {
        await downloadBookFile(currentBook.id, currentBook.title, 'raw');
      } catch (err) {
        showMsg('actionMsg', err.message, 'error');
      }
    });
  }

  const saveBtn = document.getElementById('saveShelfBtn');
  if (saveBtn) {
    saveBtn.addEventListener('click', async () => {
      try {
        if (currentBook.is_saved) {
          await api('/library/' + currentBook.id, { method: 'DELETE' });
          showMsg('actionMsg', 'Removed from your saved shelf.', 'success');
        } else {
          await api('/library/' + currentBook.id, { method: 'POST', body: JSON.stringify({ is_saved: 1 }) });
          showMsg('actionMsg', 'Saved to My Library.', 'success');
        }
        loadBook();
      } catch (err) {
        showMsg('actionMsg', err.message, 'error');
      }
    });
  }

  const buyBtn = document.getElementById('buyBtn');
  if (buyBtn) {
    buyBtn.addEventListener('click', () => {
      openCheckoutModal();
    });
  }
}

function openCheckoutModal() {
  const modalCard = document.querySelector('#checkoutModal .modal-card');
  const loggedUser = getUser();

  if (!loggedUser) {
    const returnUrl = `book.html?id=${currentBook.id}&checkout=1`;
    modalCard.innerHTML = `
      <div class="modal-head">
        <div>
          <h3>Sign In to Buy &amp; Unlock</h3>
          <p class="muted" style="font-size:0.84rem;">${escapeHtml(currentBook.title)}</p>
        </div>
        <button class="close-btn" onclick="closeCheckoutModal()" aria-label="Close">&times;</button>
      </div>
      <div class="role-explain">
        You are browsing as a <strong>Guest</strong>. Sign in or create a free Reader account so your purchase receipt is saved to your database account and unlocked inside <strong>My Library</strong>.
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;margin-top:16px;">
        <a class="btn" href="login.html?role=user&next=${encodeURIComponent(returnUrl)}">Sign In as Reader &amp; Continue</a>
        <a class="btn btn-outline" href="login.html?mode=register&role=user&next=${encodeURIComponent(returnUrl)}">Create Reader Account &amp; Continue</a>
      </div>
    `;
    document.getElementById('checkoutModal').classList.add('open');
    return;
  }

  modalCard.innerHTML = `
    <div class="modal-head">
      <div>
        <h3>Demo Checkout</h3>
        <p class="muted" style="font-size:0.84rem;">${escapeHtml(currentBook.title)} by ${escapeHtml(currentBook.author)}</p>
      </div>
      <button class="close-btn" onclick="closeCheckoutModal()" aria-label="Close">&times;</button>
    </div>
    <div class="demo-notice">
      <strong>Simulated SQL Transaction:</strong> Records your order in the <code>purchases</code> table and unlocks all chapters + file download immediately. No real money is charged.
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);">
      <span class="muted">Edition Total</span>
      <strong style="font-size:1.25rem;font-family:var(--serif);">&#8377;${currentBook.price}</strong>
    </div>
    <div class="pay-tabs">
      <button type="button" class="pay-tab active" data-method="demo_upi">UPI (Demo)</button>
      <button type="button" class="pay-tab" data-method="demo_card">Card (Demo)</button>
      <button type="button" class="pay-tab" data-method="demo_netbanking">NetBanking</button>
    </div>
    <div id="payMethodFields" class="form-group">
      <label for="payInput">Demo UPI ID</label>
      <input type="text" id="payInput" value="reader@okkitab" />
    </div>
    <div id="checkoutMsg" class="msg"></div>
    <button type="button" class="btn" style="width:100%;" id="confirmPayBtn">Complete Demo Purchase</button>
  `;

  modalCard.querySelectorAll('.pay-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      modalCard.querySelectorAll('.pay-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      selectedPayMethod = tab.dataset.method;
      const label = modalCard.querySelector('#payMethodFields label');
      const input = modalCard.querySelector('#payInput');
      if (selectedPayMethod === 'demo_upi') { label.textContent = 'Demo UPI ID'; input.value = 'reader@okkitab'; }
      else if (selectedPayMethod === 'demo_card') { label.textContent = 'Test Card Number'; input.value = '4242 •••• •••• 4242'; }
      else { label.textContent = 'Demo Bank'; input.value = 'State Bank Test Portal'; }
    });
  });

  modalCard.querySelector('#confirmPayBtn').addEventListener('click', async () => {
    try {
      const data = await api(`/books/${currentBook.id}/purchase`, {
        method: 'POST',
        body: JSON.stringify({ payment_method: selectedPayMethod })
      });
      modalCard.innerHTML = `
        <div class="modal-head">
          <div>
            <span class="badge badge-free" style="margin-bottom:6px;">Payment Recorded &amp; Unlocked</span>
            <h3>Order Confirmed!</h3>
          </div>
          <button class="close-btn" onclick="closeCheckoutModal()" aria-label="Close">&times;</button>
        </div>
        <ul class="info-list" style="margin-bottom:16px;">
          <li><span class="muted">Ebook</span><strong>${escapeHtml(currentBook.title)}</strong></li>
          <li><span class="muted">Receipt Ref</span><code>${escapeHtml(data.purchase.transaction_ref)}</code></li>
          <li><span class="muted">Method</span><strong>${escapeHtml(data.purchase.payment_method)}</strong></li>
          <li><span class="muted">Amount</span><strong>&#8377;${data.purchase.amount}</strong></li>
        </ul>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <a class="btn" style="flex:1;" href="reader.html?id=${currentBook.id}">Read Full Book Now</a>
          <a class="btn btn-outline" style="flex:1;" href="library.html">Open My Library</a>
        </div>
      `;
      loadBook();
    } catch (err) {
      showMsg('checkoutMsg', err.message, 'error');
    }
  });

  document.getElementById('checkoutModal').classList.add('open');
}

function closeCheckoutModal() {
  document.getElementById('checkoutModal').classList.remove('open');
}

async function loadReviews() {
  const container = document.getElementById('reviewsList');
  try {
    const { reviews } = await api('/books/' + bookId + '/reviews');
    if (!reviews.length) {
      container.innerHTML = '<p class="muted">No reviews yet. Be the first to review this book.</p>';
      return;
    }
    container.innerHTML = reviews.map((r) => `
      <div class="review">
        <div class="r-head">
          <span class="r-name">${escapeHtml(r.user_name)}</span>
          <span class="rating">&#9733; ${r.rating}/5</span>
        </div>
        <div>${escapeHtml(r.comment || '')}</div>
        <div class="muted" style="font-size:0.78rem;margin-top:4px;">${escapeHtml((r.created_at || '').slice(0, 19).replace('T', ' '))}</div>
      </div>
    `).join('');
  } catch {
    container.innerHTML = '<p class="muted">Could not load reviews.</p>';
  }
}

const user = getUser();
const form = document.getElementById('reviewForm');
const note = document.getElementById('reviewLoginNote');
if (!user) {
  form.style.display = 'none';
  note.style.display = 'block';
} else {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rating = document.getElementById('rating').value;
    const comment = document.getElementById('comment').value.trim();
    try {
      const data = await api('/books/' + bookId + '/reviews', {
        method: 'POST',
        body: JSON.stringify({ rating: Number(rating), comment })
      });
      showMsg('reviewMsg', data.message + ' Added to Recommendations!', 'success');
      localStorage.setItem('kg_review_ping', String(Date.now()));
      document.getElementById('comment').value = '';
      loadReviews();
      loadBook();
    } catch (err) {
      showMsg('reviewMsg', err.message, 'error');
    }
  });
}

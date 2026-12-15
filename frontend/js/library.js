/**
 * js/library.js - Personal reading shelf, progress bars, and purchase receipts.
 */
renderNav('library');

const user = getUser();
if (!user) {
  document.getElementById('libraryMain').innerHTML = `
    <div class="form-card">
      <h2>Sign In Required</h2>
      <p class="sub">Login to view your saved books, reading progress, and purchase receipts.</p>
      <a class="btn" href="login.html?next=library.html">Go to Login</a>
    </div>`;
} else {
  loadShelf();
  loadOrders();
}

async function loadShelf() {
  const grid = document.getElementById('shelfGrid');
  try {
    const { books } = await api('/library');
    document.getElementById('shelfCount').textContent = `${books.length} book${books.length === 1 ? '' : 's'}`;
    if (!books.length) {
      grid.innerHTML = '<div class="empty">Your shelf is empty. <a href="index.html">Browse open-source books</a> to start reading.</div>';
      return;
    }
    grid.innerHTML = books.map((b) => `
      <article class="book-card">
        <div class="book-card-top">
          ${renderBookCover(b, 'sm')}
          <div class="book-info">
            <div class="book-cat">${escapeHtml(b.category_name || 'General')}</div>
            <h3><a href="book.html?id=${b.id}" style="color:inherit;">${escapeHtml(b.title)}</a></h3>
            <div class="author">${escapeHtml(b.author)}</div>
            <div style="margin-top:8px;">
              ${b.transaction_ref ? '<span class="badge badge-owned">Purchased</span>' : '<span class="badge badge-free">Saved</span>'}
            </div>
          </div>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;font-size:0.78rem;" class="muted">
            <span>Reading progress</span>
            <strong>${b.progress_percent || 0}%</strong>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${b.progress_percent || 0}%;"></div>
          </div>
        </div>
        <div class="meta">
          <a class="btn btn-sm" href="reader.html?id=${b.id}">${b.progress_percent > 0 ? 'Continue' : 'Start Reading'}</a>
          <a class="btn btn-outline btn-sm" href="book.html?id=${b.id}">Details</a>
        </div>
      </article>
    `).join('');
  } catch (err) {
    grid.innerHTML = `<div class="empty">Error: ${escapeHtml(err.message)}</div>`;
  }
}

async function loadOrders() {
  const tbody = document.getElementById('ordersTable');
  try {
    const { orders } = await api('/orders');
    if (!orders.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="muted">No purchases yet.</td></tr>';
      return;
    }
    tbody.innerHTML = orders.map((o) => `
      <tr>
        <td><code>${escapeHtml(o.transaction_ref)}</code></td>
        <td><a href="book.html?id=${o.ebook_id}">${escapeHtml(o.book_title)}</a></td>
        <td>${escapeHtml(o.payment_method)}</td>
        <td>${Number(o.amount) > 0 ? '&#8377;' + o.amount : 'Free'}</td>
        <td>${escapeHtml((o.created_at || '').slice(0, 19).replace('T', ' '))}</td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="5">Error: ${escapeHtml(err.message)}</td></tr>`;
  }
}

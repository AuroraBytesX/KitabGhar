/**
 * js/admin.js - Platform Administrator Console.
 * Manages catalog moderation, genres, user roles, and store transaction auditing.
 */
renderNav('admin');

const user = getUser();
if (!user || user.role !== 'admin') {
  document.getElementById('adminMain').innerHTML = `
    <div class="form-card">
      <h2>Administrator Access Required</h2>
      <p class="sub">The Admin Console is restricted to platform administrators for moderating books, managing genres, users, and store orders.</p>
      <a class="btn" href="login.html?role=admin&next=admin.html">Sign In as Admin</a>
    </div>`;
} else {
  loadOverview();
  loadAllBooks();
  bindCategoryForm();
}

async function loadOverview() {
  try {
    const data = await api('/admin/overview');
    document.getElementById('adminStatsGrid').innerHTML = `
      <div class="stat-card"><div class="label">Catalog Ebooks</div><div class="value">${data.stats.books}</div></div>
      <div class="stat-card"><div class="label">Registered Users</div><div class="value">${data.stats.users}</div></div>
      <div class="stat-card"><div class="label">Completed Orders</div><div class="value">${data.stats.orders}</div></div>
      <div class="stat-card"><div class="label">Demo Revenue</div><div class="value">&#8377;${data.stats.demoRevenue}</div></div>
    `;

    const usersBody = document.getElementById('usersTable');
    usersBody.innerHTML = data.users.map((u) => `
      <tr>
        <td>${escapeHtml(u.name)}</td>
        <td>${escapeHtml(u.email)}</td>
        <td>
          <select class="role-select" data-uid="${u.id}" style="padding:4px 8px;border-radius:6px;border:1px solid var(--border);background:var(--surface);color:var(--ink);">
            <option value="user" ${u.role === 'user' ? 'selected' : ''}>Reader (user)</option>
            <option value="author" ${u.role === 'author' ? 'selected' : ''}>Author</option>
            <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option>
          </select>
        </td>
      </tr>
    `).join('');

    usersBody.querySelectorAll('.role-select').forEach((sel) => {
      sel.addEventListener('change', async () => {
        try {
          await api(`/admin/users/${sel.dataset.uid}/role`, {
            method: 'PUT',
            body: JSON.stringify({ role: sel.value })
          });
          showMsg('userMsg', 'User role updated.', 'success');
        } catch (err) {
          showMsg('userMsg', err.message, 'error');
        }
      });
    });

    const ordersBody = document.getElementById('adminOrdersTable');
    if (data.recentOrders && data.recentOrders.length) {
      ordersBody.innerHTML = data.recentOrders.map((o) => `
        <tr>
          <td><code>${escapeHtml(o.transaction_ref)}</code></td>
          <td>${escapeHtml(o.user_name)} <span class="muted">(${escapeHtml(o.user_email)})</span></td>
          <td><a href="book.html?id=${o.ebook_id}">${escapeHtml(o.book_title)}</a></td>
          <td>${escapeHtml(o.payment_method)}</td>
          <td>&#8377;${o.amount}</td>
          <td>${escapeHtml((o.created_at || '').slice(0, 19).replace('T', ' '))}</td>
        </tr>
      `).join('');
    }
  } catch (err) {
    console.error(err);
  }
}

async function loadAllBooks() {
  const tbody = document.getElementById('adminBooksTable');
  try {
    const { books } = await api('/books');
    if (!books.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="muted">No books in catalog.</td></tr>';
      return;
    }
    tbody.innerHTML = books.map((b) => `
      <tr>
        <td>${b.id}</td>
        <td><a href="book.html?id=${b.id}">${escapeHtml(b.title)}</a></td>
        <td>${escapeHtml(b.author)}</td>
        <td>${escapeHtml(b.category_name || '-')}</td>
        <td>${escapeHtml(b.source_type || 'local')}</td>
        <td>${Number(b.price || 0) <= 0 ? 'Free' : '&#8377;' + b.price}</td>
        <td style="display:flex;gap:6px;">
          <button class="btn btn-outline btn-sm price-btn" data-id="${b.id}" data-price="${Number(b.price || 0)}" data-title="${escapeHtml(b.title)}">Price</button>
          <button class="btn btn-danger btn-sm del-btn" data-id="${b.id}" data-title="${escapeHtml(b.title)}">Delete</button>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('.price-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const next = prompt(`Set price in INR for "${btn.dataset.title}" (0 = Free):`, btn.dataset.price);
        if (next === null) return;
        const parsed = Number(next);
        if (Number.isNaN(parsed) || parsed < 0) return alert('Enter a valid non-negative price.');
        await api('/books/' + btn.dataset.id, { method: 'PUT', body: JSON.stringify({ price: parsed }) });
        showMsg('bookMsg', `Updated price for "${btn.dataset.title}".`, 'success');
        loadAllBooks();
      });
    });

    tbody.querySelectorAll('.del-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm(`Delete "${btn.dataset.title}"?`)) return;
        await api('/books/' + btn.dataset.id, { method: 'DELETE' });
        showMsg('bookMsg', 'Book removed from catalog.', 'success');
        loadAllBooks();
        loadOverview();
      });
    });
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7">Error: ${escapeHtml(err.message)}</td></tr>`;
  }
}

function bindCategoryForm() {
  document.getElementById('categoryForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('catName').value.trim();
    const description = document.getElementById('catDesc').value.trim();
    try {
      await api('/categories', { method: 'POST', body: JSON.stringify({ name, description }) });
      showMsg('catMsg', `Added genre "${name}".`, 'success');
      e.target.reset();
    } catch (err) {
      showMsg('catMsg', err.message, 'error');
    }
  });
}

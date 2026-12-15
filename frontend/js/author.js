/**
 * js/author.js - Dedicated Author Publishing Studio.
 * Authors can write chapters in-browser or upload ebook files, set pricing, and manage their own releases.
 */
renderNav('author');

const user = getUser();
let publishMode = 'write';

if (!user || (user.role !== 'author' && user.role !== 'admin')) {
  document.getElementById('authorMain').innerHTML = `
    <div class="form-card">
      <h2>Author Studio Access</h2>
      <p class="sub">Sign in with an Author account (or create an Author account) to write stories, light novels, or upload ebooks for readers.</p>
      <a class="btn" href="login.html?role=author&next=author.html">Sign In as Author</a>
      <p class="form-footer">Want to publish your own books? <a href="login.html?mode=register&role=author&next=author.html">Create an Author Account</a></p>
    </div>`;
} else {
  document.getElementById('authorName').value = user.name;
  loadCategories();
  loadAuthorBooks();
  bindTabs();
  bindPublishForm();
}

function bindTabs() {
  document.getElementById('publishInputTabs').addEventListener('click', (e) => {
    const tab = e.target.closest('.mode-tab');
    if (!tab) return;
    document.querySelectorAll('#publishInputTabs .mode-tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    publishMode = tab.dataset.mode;
    document.getElementById('writeModeBox').style.display = publishMode === 'write' ? 'block' : 'none';
    document.getElementById('fileModeBox').style.display = publishMode === 'file' ? 'block' : 'none';
  });
}

async function loadCategories() {
  try {
    const { categories } = await api('/categories');
    const sel = document.getElementById('category');
    sel.innerHTML = '<option value="">Select genre</option>';
    categories.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.name;
      sel.appendChild(opt);
    });
  } catch (e) {
    console.error(e);
  }
}

async function loadAuthorBooks() {
  const tbody = document.getElementById('authorBooksTable');
  try {
    const { books } = await api('/books?mine=1');
    document.getElementById('authorTotalBooks').textContent = books.length;
    document.getElementById('authorTotalReviews').textContent = books.reduce((sum, b) => sum + Number(b.review_count || 0), 0);

    if (!books.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="muted">You have not published any ebooks yet.</td></tr>';
      return;
    }

    tbody.innerHTML = books.map((b) => `
      <tr>
        <td><a href="book.html?id=${b.id}">${escapeHtml(b.title)}</a></td>
        <td>${escapeHtml(b.category_name || '-')}</td>
        <td>${Number(b.price || 0) <= 0 ? 'Free' : '&#8377;' + b.price}</td>
        <td>${b.review_count || 0}</td>
        <td style="display:flex;gap:6px;flex-wrap:wrap;">
          <a class="btn btn-outline btn-sm" href="reader.html?id=${b.id}">Read</a>
          <button class="btn btn-outline btn-sm edit-btn" data-id="${b.id}" data-price="${Number(b.price || 0)}" data-title="${escapeHtml(b.title)}">Price</button>
          <button class="btn btn-danger btn-sm del-btn" data-id="${b.id}" data-title="${escapeHtml(b.title)}">Delete</button>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('.edit-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const next = prompt(`New price in INR for "${btn.dataset.title}" (0 = Free):`, btn.dataset.price);
        if (next === null) return;
        const parsed = Number(next);
        if (Number.isNaN(parsed) || parsed < 0) return alert('Enter a valid non-negative price.');
        await api('/books/' + btn.dataset.id, { method: 'PUT', body: JSON.stringify({ price: parsed }) });
        showMsg('msg', 'Price updated.', 'success');
        loadAuthorBooks();
      });
    });

    tbody.querySelectorAll('.del-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm(`Delete "${btn.dataset.title}"?`)) return;
        await api('/books/' + btn.dataset.id, { method: 'DELETE' });
        showMsg('msg', 'Book deleted.', 'success');
        loadAuthorBooks();
      });
    });
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="5">Error: ${escapeHtml(err.message)}</td></tr>`;
  }
}

function bindPublishForm() {
  document.getElementById('authorForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append('title', document.getElementById('title').value.trim());
    fd.append('author', document.getElementById('authorName').value.trim());
    fd.append('category_id', document.getElementById('category').value);
    fd.append('price', document.getElementById('price').value || '0');
    fd.append('published_year', document.getElementById('published_year').value.trim());
    fd.append('cover_color', document.getElementById('cover_color').value);
    fd.append('description', document.getElementById('description').value.trim());

    if (publishMode === 'file') {
      const file = document.getElementById('ebook').files[0];
      if (!file) {
        showMsg('msg', 'Please select an ebook file or switch to Write Chapters Directly.', 'error');
        return;
      }
      fd.append('ebook', file);
    } else {
      const txt = document.getElementById('contentText').value.trim();
      if (!txt) {
        showMsg('msg', 'Please write at least one chapter or switch to Upload File.', 'error');
        return;
      }
      fd.append('content_text', txt);
    }

    try {
      const data = await api('/books', { method: 'POST', body: fd });
      showMsg('msg', `${data.message} Readers can now view it in Browse.`, 'success');
      e.target.reset();
      document.getElementById('authorName').value = user.name;
      loadAuthorBooks();
    } catch (err) {
      showMsg('msg', err.message, 'error');
    }
  });
}

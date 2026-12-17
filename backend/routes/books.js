/**
 * routes/books.js - Ebook, category, reader, download, and recommendation routes.
 */
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { all, get, run } = require('../db');
const { authenticate, optionalAuth, requireRole, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const safeExt = path.extname(file.originalname).toLowerCase();
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + safeExt);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['.pdf', '.epub', '.mobi', '.txt', '.md'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error('Only PDF, EPUB, MOBI, TXT, or MD files are allowed'));
  }
});

function hasBookAccess(book, user) {
  if (!book) return false;
  if (Number(book.price || 0) <= 0) return true;
  if (!user) return false;
  if (user.role === 'admin' || user.id === book.uploaded_by) return true;
  const purchase = get(
    "SELECT id FROM purchases WHERE user_id = ? AND ebook_id = ? AND status = 'completed'",
    [user.id, book.id]
  );
  return Boolean(purchase);
}

function parseChaptersFromText(rawText) {
  let normalized = String(rawText || '').replace(/\r\n/g, '\n');

  // Check custom === Chapter === format first
  const markerRegex = /^===\s+([^=\n]+?)\s+===$/gm;
  const matches = [...normalized.matchAll(markerRegex)];

  if (matches.length > 0) {
    const chapters = [];
    for (let i = 0; i < matches.length; i++) {
      const start = matches[i].index + matches[i][0].length;
      const end = i + 1 < matches.length ? matches[i + 1].index : normalized.length;
      const body = normalized
        .slice(start, end)
        .replace(/\n={20,}[\s\S]*$/m, '')
        .trim();
      chapters.push({
        index: i,
        title: matches[i][1].trim(),
        content: body
      });
    }
    return chapters;
  }

  // Strip Project Gutenberg header/footer boilerplate for clean Kindle-like reading
  const startMatch = normalized.match(/\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[\s\S]*?\*\*\*/i);
  if (startMatch) normalized = normalized.slice(startMatch.index + startMatch[0].length);
  const endMatch = normalized.match(/\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK/i);
  if (endMatch) normalized = normalized.slice(0, endMatch.index);
  normalized = normalized.trim();

  // Detect real novel chapters (CHAPTER I, Chapter 1, BOOK I, STAVE I, LETTER I, PART I, ROMAN NUMERAL lines)
  const chapterRegex = /^(?:CHAPTER\s+[IVXLCDM0-9]+[^\n]*|Chapter\s+[IVXLCDM0-9]+[^\n]*|BOOK\s+[IVXLCDM0-9]+[^\n]*|PART\s+[IVXLCDM0-9]+[^\n]*|LETTER\s+[IVXLCDM0-9]+[^\n]*|FIRST\s+BOOK[^\n]*|[IVXLCDM]+\.\s+[A-Z][^\n]{2,60})$/gm;
  const chMatches = [...normalized.matchAll(chapterRegex)];

  if (chMatches.length >= 2) {
    const chapters = [];
    for (let i = 0; i < chMatches.length; i++) {
      const start = chMatches[i].index + chMatches[i][0].length;
      const end = i + 1 < chMatches.length ? chMatches[i + 1].index : normalized.length;
      const body = normalized.slice(start, end).trim();
      if (body.length > 120) {
        chapters.push({
          index: chapters.length,
          title: chMatches[i][0].trim(),
          content: body
        });
      }
    }
    if (chapters.length >= 2) return chapters;
  }

  // Fallback: chunk long texts into comfortable ~4500-char reading sections on paragraph boundaries
  const paragraphs = normalized.split(/\n{2,}/).filter((p) => p.trim());
  const chapters = [];
  let bucket = [];
  let charCount = 0;

  for (const p of paragraphs) {
    bucket.push(p.trim());
    charCount += p.length;
    if (charCount >= 4500) {
      chapters.push({
        index: chapters.length,
        title: `Section ${chapters.length + 1}`,
        content: bucket.join('\n\n')
      });
      bucket = [];
      charCount = 0;
    }
  }
  if (bucket.length > 0 || chapters.length === 0) {
    chapters.push({
      index: chapters.length,
      title: chapters.length === 0 ? 'Full Text' : `Section ${chapters.length + 1}`,
      content: bucket.join('\n\n') || normalized.trim()
    });
  }
  return chapters;
}

// GET /api/categories
router.get('/categories', (req, res) => {
  const categories = all(`
    SELECT c.*, COUNT(e.id) as book_count
    FROM categories c
    LEFT JOIN ebooks e ON e.category_id = c.id
    GROUP BY c.id
    ORDER BY c.name ASC
  `);
  res.json({ categories });
});

// POST /api/categories (admin only)
router.post('/categories', authenticate, requireAdmin, (req, res) => {
  const { name, description } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ message: 'Category name is required' });
  }
  const existing = get('SELECT id FROM categories WHERE LOWER(name) = ?', [String(name).trim().toLowerCase()]);
  if (existing) return res.status(409).json({ message: 'Category already exists' });

  const id = run('INSERT INTO categories (name, description) VALUES (?, ?)', [
    String(name).trim(),
    description ? String(description).trim() : ''
  ]);
  res.status(201).json({ message: 'Category created', id });
});

// GET /api/books/suggest?q= - Fast autocomplete suggestions for KitabGhar Library
router.get('/books/suggest', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (q.length < 1) return res.json({ suggestions: [] });

  const tokens = q.split(/\s+/).filter(Boolean).slice(0, 5);
  let sql = `
    SELECT e.id, e.title, e.author, e.price, c.name as category_name
    FROM ebooks e
    LEFT JOIN categories c ON e.category_id = c.id
    WHERE 1=1
  `;
  const params = [];
  for (const tok of tokens) {
    sql += ' AND (LOWER(e.title) LIKE ? OR LOWER(e.author) LIKE ? OR LOWER(e.description) LIKE ? OR LOWER(COALESCE(c.name, \'\')) LIKE ?)';
    const like = `%${tok}%`;
    params.push(like, like, like, like);
  }
  sql += ' ORDER BY e.title ASC LIMIT 6';
  res.json({ suggestions: all(sql, params) });
});

// GET /api/books?search=&category=&pricing=&sort=&mine=
router.get('/books', optionalAuth, (req, res) => {
  const { search, category, pricing, sort, mine } = req.query;
  let sql = `
    SELECT e.*, c.name as category_name, u.name as uploader_name,
      (SELECT ROUND(AVG(rating),1) FROM reviews r WHERE r.ebook_id = e.id) as avg_rating,
      (SELECT COUNT(*) FROM reviews r WHERE r.ebook_id = e.id) as review_count
    FROM ebooks e
    LEFT JOIN categories c ON e.category_id = c.id
    LEFT JOIN users u ON e.uploaded_by = u.id
    WHERE 1=1
  `;
  const params = [];

  if (search) {
    const tokens = String(search).trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
    for (const tok of tokens) {
      sql += " AND (LOWER(e.title) LIKE ? OR LOWER(e.author) LIKE ? OR LOWER(e.description) LIKE ? OR LOWER(COALESCE(c.name, '')) LIKE ?)";
      const term = `%${tok}%`;
      params.push(term, term, term, term);
    }
  }
  if (category) {
    sql += ' AND e.category_id = ?';
    params.push(Number(category));
  }
  if (pricing === 'free') {
    sql += ' AND COALESCE(e.price, 0) <= 0';
  } else if (pricing === 'paid') {
    sql += ' AND COALESCE(e.price, 0) > 0';
  }
  if (mine === '1' && req.user) {
    sql += ' AND e.uploaded_by = ?';
    params.push(req.user.id);
  }

  if (sort === 'rating') {
    sql += ' ORDER BY COALESCE(avg_rating, 0) DESC, review_count DESC, e.id DESC';
  } else if (sort === 'title') {
    sql += ' ORDER BY LOWER(e.title) ASC';
  } else if (sort === 'price_asc') {
    sql += ' ORDER BY COALESCE(e.price, 0) ASC, e.id DESC';
  } else {
    sql += ' ORDER BY e.created_at DESC, e.id DESC';
  }

  const books = all(sql, params);

  let purchasedIds = new Set();
  let savedIds = new Set();
  if (req.user) {
    all("SELECT ebook_id FROM purchases WHERE user_id = ? AND status = 'completed'", [req.user.id])
      .forEach((p) => purchasedIds.add(p.ebook_id));
    all('SELECT ebook_id FROM library WHERE user_id = ? AND is_saved = 1', [req.user.id])
      .forEach((l) => savedIds.add(l.ebook_id));
  }

  const enriched = books.map((b) => ({
    ...b,
    is_purchased: purchasedIds.has(b.id),
    is_saved: savedIds.has(b.id),
    has_access:
      Number(b.price || 0) <= 0 ||
      purchasedIds.has(b.id) ||
      Boolean(req.user && (req.user.role === 'admin' || req.user.id === b.uploaded_by))
  }));

  res.json({ books: enriched });
});

// GET /api/recommendations - Real-time community reviewed books + personalized recommendations
router.get('/recommendations', optionalAuth, (req, res) => {
  const selectFields = `
    SELECT e.*, c.name as category_name,
      (SELECT ROUND(AVG(rating),1) FROM reviews r WHERE r.ebook_id = e.id) as avg_rating,
      (SELECT COUNT(*) FROM reviews r WHERE r.ebook_id = e.id) as review_count,
      (SELECT r.comment FROM reviews r WHERE r.ebook_id = e.id ORDER BY r.created_at DESC, r.id DESC LIMIT 1) as latest_review_comment,
      (SELECT r.rating FROM reviews r WHERE r.ebook_id = e.id ORDER BY r.created_at DESC, r.id DESC LIMIT 1) as latest_review_rating,
      (SELECT u.name FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.ebook_id = e.id ORDER BY r.created_at DESC, r.id DESC LIMIT 1) as latest_reviewer_name,
      (SELECT MAX(r.created_at) FROM reviews r WHERE r.ebook_id = e.id) as latest_review_at
  `;

  // 1. Real-time: prioritize recently reviewed & rated books so new reader comments appear immediately
  let books = all(
    `${selectFields}
     FROM ebooks e
     LEFT JOIN categories c ON e.category_id = c.id
     WHERE EXISTS (SELECT 1 FROM reviews r WHERE r.ebook_id = e.id)
     ORDER BY latest_review_at DESC, COALESCE(avg_rating, 0) DESC
     LIMIT 4`
  );

  // 2. Personalized fill from user's preferred categories if < 4 reviewed books
  if (books.length < 4 && req.user) {
    const preferredCats = all(
      `SELECT DISTINCT e.category_id
       FROM ebooks e
       WHERE e.id IN (
         SELECT ebook_id FROM library WHERE user_id = ?
         UNION
         SELECT ebook_id FROM purchases WHERE user_id = ?
         UNION
         SELECT ebook_id FROM reviews WHERE user_id = ? AND rating >= 4
       ) AND e.category_id IS NOT NULL`,
      [req.user.id, req.user.id, req.user.id]
    ).map((r) => r.category_id);

    if (preferredCats.length > 0) {
      const existingIds = books.map((b) => b.id);
      const notInSql = existingIds.length ? `AND e.id NOT IN (${existingIds.join(',')})` : '';
      const placeholders = preferredCats.map(() => '?').join(',');
      const personalFill = all(
        `${selectFields}
         FROM ebooks e
         LEFT JOIN categories c ON e.category_id = c.id
         WHERE e.category_id IN (${placeholders})
           ${notInSql}
           AND e.id NOT IN (SELECT ebook_id FROM purchases WHERE user_id = ?)
         ORDER BY COALESCE(avg_rating, 4.0) DESC, e.id DESC
         LIMIT ?`,
        [...preferredCats, req.user.id, 4 - books.length]
      );
      books = books.concat(personalFill);
    }
  }

  // 3. Fallback fill with featured catalog books
  if (books.length < 4) {
    const existingIds = books.map((b) => b.id);
    const excludeSql = existingIds.length ? `WHERE e.id NOT IN (${existingIds.join(',')})` : '';
    const fill = all(
      `${selectFields}
       FROM ebooks e
       LEFT JOIN categories c ON e.category_id = c.id
       ${excludeSql}
       ORDER BY COALESCE(avg_rating, 0) DESC, review_count DESC, e.id ASC
       LIMIT ?`,
      [4 - books.length]
    );
    books = books.concat(fill);
  }

  res.json({
    personalized: Boolean(req.user),
    hasCommunityReviews: books.some((b) => Number(b.review_count || 0) > 0),
    books
  });
});

// GET /api/books/:id
router.get('/books/:id', optionalAuth, (req, res) => {
  const book = get(
    `SELECT e.*, c.name as category_name, u.name as uploader_name,
      (SELECT ROUND(AVG(rating),1) FROM reviews r WHERE r.ebook_id = e.id) as avg_rating,
      (SELECT COUNT(*) FROM reviews r WHERE r.ebook_id = e.id) as review_count
     FROM ebooks e
     LEFT JOIN categories c ON e.category_id = c.id
     LEFT JOIN users u ON e.uploaded_by = u.id
     WHERE e.id = ?`,
    [Number(req.params.id)]
  );
  if (!book) return res.status(404).json({ message: 'Book not found' });

  const access = hasBookAccess(book, req.user);
  let purchase = null;
  let lib = null;
  if (req.user) {
    purchase = get(
      "SELECT id, transaction_ref, amount, payment_method, created_at FROM purchases WHERE user_id = ? AND ebook_id = ? AND status = 'completed'",
      [req.user.id, book.id]
    );
    lib = get('SELECT progress_percent, last_chapter, is_saved FROM library WHERE user_id = ? AND ebook_id = ?', [
      req.user.id,
      book.id
    ]);
  }

  res.json({
    book: {
      ...book,
      has_access: access,
      is_purchased: Boolean(purchase),
      purchase,
      is_saved: Boolean(lib && lib.is_saved),
      progress_percent: lib ? lib.progress_percent : 0,
      last_chapter: lib ? lib.last_chapter : 0
    }
  });
});

// GET /api/books/:id/read - Interactive Ebook Reader content with preview paywall
router.get('/books/:id/read', optionalAuth, (req, res) => {
  const book = get(
    `SELECT e.*, c.name as category_name
     FROM ebooks e
     LEFT JOIN categories c ON e.category_id = c.id
     WHERE e.id = ?`,
    [Number(req.params.id)]
  );
  if (!book) return res.status(404).json({ message: 'Book not found' });
  if (!book.file_path) return res.status(404).json({ message: 'No readable file attached to this book' });

  const filePath = path.join(uploadDir, path.basename(book.file_path));
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ message: 'Ebook file missing from server storage' });
  }

  const ext = path.extname(book.file_path).toLowerCase();
  const fullAccess = hasBookAccess(book, req.user);

  if (ext === '.txt' || ext === '.md') {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const allChapters = parseChaptersFromText(raw);
    const chapters = fullAccess ? allChapters : allChapters.slice(0, 1);

    return res.json({
      book: {
        id: book.id,
        title: book.title,
        author: book.author,
        category_name: book.category_name,
        price: Number(book.price || 0),
        cover_color: book.cover_color,
        source_type: book.source_type || 'local'
      },
      format: ext.slice(1).toUpperCase(),
      fullAccess,
      previewOnly: !fullAccess,
      totalChapters: allChapters.length,
      chapters
    });
  }

  // Binary formats (PDF / EPUB / MOBI)
  return res.json({
    book: {
      id: book.id,
      title: book.title,
      author: book.author,
      category_name: book.category_name,
      price: Number(book.price || 0),
      cover_color: book.cover_color
    },
    format: ext.slice(1).toUpperCase(),
    fullAccess,
    previewOnly: !fullAccess,
    totalChapters: 1,
    fileUrl: fullAccess ? `/uploads/${encodeURIComponent(book.file_path)}` : null,
    chapters: fullAccess
      ? []
      : [
          {
            index: 0,
            title: 'Paid Edition Locked',
            content:
              'Complete the Demo Checkout on the book page to unlock full viewing and downloading of this document.'
          }
        ]
  });
});

// GET /api/books/:id/download?format=pdf|raw - Controlled download endpoint (supports real PDF generation)
router.get('/books/:id/download', optionalAuth, (req, res) => {
  const book = get(
    `SELECT e.*, c.name as category_name FROM ebooks e LEFT JOIN categories c ON e.category_id = c.id WHERE e.id = ?`,
    [Number(req.params.id)]
  );
  if (!book) return res.status(404).json({ message: 'Book not found' });
  if (!book.file_path) return res.status(404).json({ message: 'No file uploaded for this book' });

  if (!hasBookAccess(book, req.user)) {
    return res.status(403).json({ message: 'Purchase this edition to download the full file' });
  }

  const fp = path.join(uploadDir, path.basename(book.file_path));
  if (!fs.existsSync(fp)) return res.status(404).json({ message: 'File missing on disk' });

  const ext = path.extname(book.file_path).toLowerCase();
  const safeName = book.title.replace(/[^a-z0-9-_ ]/gi, '').trim().replace(/\s+/g, '_') || 'ebook';

  // Generate a complete multi-page PDF on the fly for text/markdown books when ?format=pdf is requested
  if (req.query.format === 'pdf' && (ext === '.txt' || ext === '.md')) {
    const PDFDocument = require('pdfkit');
    const raw = fs.readFileSync(fp, 'utf-8');
    const chapters = parseChaptersFromText(raw);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"`);

    const doc = new PDFDocument({ margin: 56, size: 'A4' });
    doc.pipe(res);

    // Cover / Title Page
    doc.moveDown(3);
    doc.fontSize(24).font('Times-Bold').text(book.title, { align: 'center' });
    doc.moveDown(0.7);
    doc.fontSize(14).font('Times-Roman').text(`by ${book.author}`, { align: 'center' });
    doc.moveDown(1);
    doc.fontSize(11).fillColor('#555555').text(
      `${book.category_name || 'Digital Edition'}  •  ${book.published_year || '2026'}  •  KitabGhar Digital Library`,
      { align: 'center' }
    );
    if (book.description) {
      doc.moveDown(2);
      doc.fontSize(11).fillColor('#222222').text(book.description, { align: 'center', lineGap: 4 });
    }
    doc.fillColor('#000000');

    for (const ch of chapters) {
      doc.addPage();
      doc.fontSize(16).font('Times-Bold').text(ch.title);
      doc.moveDown(0.7);
      doc.fontSize(11).font('Times-Roman').text(ch.content, { lineGap: 4, align: 'left' });
    }

    doc.end();
    return;
  }

  res.download(fp, `${safeName}${ext}`);
});

// POST /api/books (admin or author) - supports uploaded file OR direct browser chapter text
router.post('/books', authenticate, requireRole('admin', 'author'), (req, res) => {
  upload.single('ebook')(req, res, (err) => {
    if (err) return res.status(400).json({ message: err.message });
    try {
      const { title, author, category_id, description, cover_url, price, published_year, cover_color, pages, content_text } = req.body;
      if (!title || !author) {
        return res.status(400).json({ message: 'Title and author are required' });
      }
      const parsedPrice = Math.max(0, Number(price || 0) || 0);
      let file_path = req.file ? req.file.filename : null;

      if (!file_path && content_text && String(content_text).trim()) {
        file_path = `author-${Date.now()}-${Math.round(Math.random() * 1e6)}.txt`;
        fs.writeFileSync(path.join(uploadDir, file_path), String(content_text).trim(), 'utf-8');
      }

      const id = run(
        `INSERT INTO ebooks (title, author, category_id, description, price, is_open_source, cover_color, published_year, pages, source_type, file_path, cover_url, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'local', ?, ?, ?)`,
        [
          String(title).trim(),
          String(author).trim(),
          category_id ? Number(category_id) : null,
          description || '',
          parsedPrice,
          parsedPrice === 0 ? 1 : 0,
          cover_color || '#1E3A5F',
          published_year ? String(published_year).trim() : String(new Date().getFullYear()),
          pages ? Number(pages) : 0,
          file_path,
          cover_url || '',
          req.user.id
        ]
      );
      res.status(201).json({ message: 'Book published successfully', bookId: id });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: 'Server error' });
    }
  });
});

// PUT /api/books/:id (admin or uploader author)
router.put('/books/:id', authenticate, requireRole('admin', 'author'), (req, res) => {
  const book = get('SELECT * FROM ebooks WHERE id = ?', [Number(req.params.id)]);
  if (!book) return res.status(404).json({ message: 'Book not found' });
  if (req.user.role !== 'admin' && book.uploaded_by !== req.user.id) {
    return res.status(403).json({ message: 'You can only edit your own published books' });
  }

  const { title, author, category_id, description, price } = req.body;
  const nextPrice = price !== undefined ? Math.max(0, Number(price) || 0) : book.price;
  run(
    `UPDATE ebooks
     SET title = ?, author = ?, category_id = ?, description = ?, price = ?, is_open_source = ?
     WHERE id = ?`,
    [
      title ? String(title).trim() : book.title,
      author ? String(author).trim() : book.author,
      category_id !== undefined ? (category_id ? Number(category_id) : null) : book.category_id,
      description !== undefined ? description : book.description,
      nextPrice,
      nextPrice === 0 ? 1 : 0,
      book.id
    ]
  );
  res.json({ message: 'Book updated' });
});

// DELETE /api/books/:id (admin or uploader author)
router.delete('/books/:id', authenticate, requireRole('admin', 'author'), (req, res) => {
  const book = get('SELECT * FROM ebooks WHERE id = ?', [Number(req.params.id)]);
  if (!book) return res.status(404).json({ message: 'Book not found' });
  if (req.user.role !== 'admin' && book.uploaded_by !== req.user.id) {
    return res.status(403).json({ message: 'You can only delete your own published books' });
  }

  if (book.file_path) {
    const fp = path.join(uploadDir, path.basename(book.file_path));
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  }
  run('DELETE FROM reviews WHERE ebook_id = ?', [book.id]);
  run('DELETE FROM purchases WHERE ebook_id = ?', [book.id]);
  run('DELETE FROM library WHERE ebook_id = ?', [book.id]);
  run('DELETE FROM ebooks WHERE id = ?', [book.id]);
  res.json({ message: 'Book deleted' });
});

// GET /api/books/:id/reviews
router.get('/books/:id/reviews', (req, res) => {
  const reviews = all(
    `SELECT r.*, u.name as user_name
     FROM reviews r JOIN users u ON r.user_id = u.id
     WHERE r.ebook_id = ? ORDER BY r.created_at DESC`,
    [Number(req.params.id)]
  );
  res.json({ reviews });
});

// POST /api/books/:id/reviews (logged in users - available on all library books)
router.post('/books/:id/reviews', authenticate, (req, res) => {
  const { rating, comment } = req.body;
  const ebookId = Number(req.params.id);
  if (!rating || Number(rating) < 1 || Number(rating) > 5) {
    return res.status(400).json({ message: 'Rating must be between 1 and 5' });
  }
  const book = get('SELECT id FROM ebooks WHERE id = ?', [ebookId]);
  if (!book) return res.status(404).json({ message: 'Book not found' });

  const existing = get('SELECT id FROM reviews WHERE user_id = ? AND ebook_id = ?', [req.user.id, ebookId]);
  if (existing) {
    run('UPDATE reviews SET rating = ?, comment = ?, created_at = CURRENT_TIMESTAMP WHERE id = ?', [
      Number(rating),
      comment || '',
      existing.id
    ]);
    return res.json({ message: 'Review updated' });
  }
  run('INSERT INTO reviews (user_id, ebook_id, rating, comment) VALUES (?, ?, ?, ?)', [
    req.user.id,
    ebookId,
    Number(rating),
    comment || ''
  ]);
  res.status(201).json({ message: 'Review added' });
});

module.exports = router;

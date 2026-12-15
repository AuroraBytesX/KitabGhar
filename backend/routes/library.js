/**
 * routes/library.js - Purchases (MVP Demo Checkout), personal library, reading progress, and admin stats.
 */
const express = require('express');
const { all, get, run } = require('../db');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// POST /api/books/:id/purchase - Demo Checkout transaction
router.post('/books/:id/purchase', authenticate, (req, res) => {
  const bookId = Number(req.params.id);
  const book = get('SELECT * FROM ebooks WHERE id = ?', [bookId]);
  if (!book) return res.status(404).json({ message: 'Book not found' });

  const existing = get(
    "SELECT * FROM purchases WHERE user_id = ? AND ebook_id = ? AND status = 'completed'",
    [req.user.id, bookId]
  );
  if (existing) {
    return res.json({
      message: 'You already own this edition.',
      alreadyOwned: true,
      purchase: existing
    });
  }

  const allowedMethods = ['demo_upi', 'demo_card', 'demo_netbanking', 'free_claim'];
  const requestedMethod = req.body.payment_method;
  const paymentMethod = Number(book.price || 0) <= 0
    ? 'free_claim'
    : allowedMethods.includes(requestedMethod)
      ? requestedMethod
      : 'demo_upi';

  const amount = Number(book.price || 0);
  const ref = `KG-DEMO-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const purchaseId = run(
    `INSERT INTO purchases (user_id, ebook_id, amount, currency, payment_method, transaction_ref, status)
     VALUES (?, ?, ?, 'INR', ?, ?, 'completed')`,
    [req.user.id, bookId, amount, paymentMethod, ref]
  );

  // Also ensure the book sits in the user's personal library
  const lib = get('SELECT id FROM library WHERE user_id = ? AND ebook_id = ?', [req.user.id, bookId]);
  if (!lib) {
    run('INSERT INTO library (user_id, ebook_id, progress_percent, last_chapter, is_saved) VALUES (?, ?, 0, 0, 1)', [
      req.user.id,
      bookId
    ]);
  } else {
    run('UPDATE library SET is_saved = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [lib.id]);
  }

  const purchase = get('SELECT * FROM purchases WHERE id = ?', [purchaseId]);
  res.status(201).json({
    message: amount > 0 ? 'Demo purchase successful! Full ebook unlocked.' : 'Added to your library!',
    purchase
  });
});

// GET /api/library - User's saved & purchased books
router.get('/library', authenticate, (req, res) => {
  const items = all(
    `SELECT e.*, c.name as category_name,
      COALESCE(l.progress_percent, 0) as progress_percent,
      COALESCE(l.last_chapter, 0) as last_chapter,
      COALESCE(l.is_saved, 0) as is_saved,
      l.updated_at as last_read_at,
      p.transaction_ref, p.amount as paid_amount, p.payment_method, p.created_at as purchased_at
     FROM ebooks e
     LEFT JOIN categories c ON e.category_id = c.id
     LEFT JOIN library l ON l.ebook_id = e.id AND l.user_id = ?
     LEFT JOIN purchases p ON p.ebook_id = e.id AND p.user_id = ? AND p.status = 'completed'
     WHERE (l.user_id = ? AND l.is_saved = 1) OR p.user_id = ?
     ORDER BY COALESCE(l.updated_at, p.created_at) DESC`,
    [req.user.id, req.user.id, req.user.id, req.user.id]
  );
  res.json({ books: items });
});

// POST /api/library/:bookId - Save bookmark or update reading progress
router.post('/library/:bookId', authenticate, (req, res) => {
  const bookId = Number(req.params.bookId);
  const book = get('SELECT id FROM ebooks WHERE id = ?', [bookId]);
  if (!book) return res.status(404).json({ message: 'Book not found' });

  const { progress_percent, last_chapter, is_saved } = req.body;
  const existing = get('SELECT * FROM library WHERE user_id = ? AND ebook_id = ?', [req.user.id, bookId]);

  if (!existing) {
    run(
      'INSERT INTO library (user_id, ebook_id, progress_percent, last_chapter, is_saved) VALUES (?, ?, ?, ?, ?)',
      [
        req.user.id,
        bookId,
        Math.min(100, Math.max(0, Number(progress_percent || 0))),
        Math.max(0, Number(last_chapter || 0)),
        is_saved === undefined ? 1 : is_saved ? 1 : 0
      ]
    );
  } else {
    run(
      `UPDATE library
       SET progress_percent = ?, last_chapter = ?, is_saved = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        progress_percent !== undefined ? Math.min(100, Math.max(0, Number(progress_percent))) : existing.progress_percent,
        last_chapter !== undefined ? Math.max(0, Number(last_chapter)) : existing.last_chapter,
        is_saved !== undefined ? (is_saved ? 1 : 0) : existing.is_saved,
        existing.id
      ]
    );
  }

  res.json({ message: 'Library updated' });
});

// DELETE /api/library/:bookId - Unsave from shelf
router.delete('/library/:bookId', authenticate, (req, res) => {
  const bookId = Number(req.params.bookId);
  run('UPDATE library SET is_saved = 0 WHERE user_id = ? AND ebook_id = ?', [req.user.id, bookId]);
  res.json({ message: 'Removed from saved shelf' });
});

// GET /api/orders - Current user's purchase receipts
router.get('/orders', authenticate, (req, res) => {
  const orders = all(
    `SELECT p.*, e.title as book_title, e.author as book_author
     FROM purchases p
     JOIN ebooks e ON e.id = p.ebook_id
     WHERE p.user_id = ?
     ORDER BY p.created_at DESC`,
    [req.user.id]
  );
  res.json({ orders });
});

// GET /api/admin/overview - Admin analytics & recent orders
router.get('/admin/overview', authenticate, requireAdmin, (req, res) => {
  const usersCount = get('SELECT COUNT(*) as count FROM users');
  const booksCount = get('SELECT COUNT(*) as count FROM ebooks');
  const ordersCount = get('SELECT COUNT(*) as count FROM purchases');
  const revenue = get('SELECT COALESCE(SUM(amount), 0) as total FROM purchases');
  const recentOrders = all(
    `SELECT p.*, u.name as user_name, u.email as user_email, e.title as book_title
     FROM purchases p
     JOIN users u ON u.id = p.user_id
     JOIN ebooks e ON e.id = p.ebook_id
     ORDER BY p.created_at DESC
     LIMIT 15`
  );
  const users = all('SELECT id, name, email, role, created_at FROM users ORDER BY id ASC');

  res.json({
    stats: {
      users: usersCount ? usersCount.count : 0,
      books: booksCount ? booksCount.count : 0,
      orders: ordersCount ? ordersCount.count : 0,
      demoRevenue: revenue ? revenue.total : 0
    },
    recentOrders,
    users
  });
});

// PUT /api/admin/users/:id/role - Admin manages user roles
router.put('/admin/users/:id/role', authenticate, requireAdmin, (req, res) => {
  const targetId = Number(req.params.id);
  const { role } = req.body;
  if (!['user', 'author', 'admin'].includes(role)) {
    return res.status(400).json({ message: 'Role must be user, author, or admin' });
  }
  const target = get('SELECT id FROM users WHERE id = ?', [targetId]);
  if (!target) return res.status(404).json({ message: 'User not found' });
  run('UPDATE users SET role = ? WHERE id = ?', [role, targetId]);
  res.json({ message: 'User role updated' });
});

module.exports = router;

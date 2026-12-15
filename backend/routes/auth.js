/**
 * routes/auth.js - Authentication routes.
 * Handles registration (Reader/Customer or Author), login, and user profile + stats.
 */
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { get, run } = require('../db');
const { authenticate, SECRET } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/register
router.post('/register', (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }
    const cleanEmail = String(email).toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ message: 'Please enter a valid email address' });
    }
    const existing = get('SELECT id FROM users WHERE email = ?', [cleanEmail]);
    if (existing) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    // Only allow 'user' or 'author' on self-registration (never 'admin')
    const assignedRole = role === 'author' ? 'author' : 'user';
    const hash = bcrypt.hashSync(password, 10);
    const id = run('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)', [
      String(name).trim(),
      cleanEmail,
      hash,
      assignedRole
    ]);

    const user = { id, name: String(name).trim(), email: cleanEmail, role: assignedRole };
    const token = jwt.sign(user, SECRET, { expiresIn: '7d' });

    return res.status(201).json({ message: 'Registered successfully', userId: id, token, user });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }
    const user = get('SELECT * FROM users WHERE email = ?', [String(email).toLowerCase().trim()]);
    if (!user) return res.status(401).json({ message: 'Invalid email or password' });
    const ok = bcrypt.compareSync(password, user.password);
    if (!ok) return res.status(401).json({ message: 'Invalid email or password' });

    const payload = { id: user.id, email: user.email, role: user.role, name: user.name };
    const token = jwt.sign(payload, SECRET, { expiresIn: '7d' });
    return res.json({ token, user: payload });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, (req, res) => {
  const user = get('SELECT id, name, email, role, created_at FROM users WHERE id = ?', [req.user.id]);
  if (!user) return res.status(404).json({ message: 'User not found' });

  const purchases = get('SELECT COUNT(*) as count FROM purchases WHERE user_id = ?', [req.user.id]);
  const library = get('SELECT COUNT(*) as count FROM library WHERE user_id = ?', [req.user.id]);
  const published = get('SELECT COUNT(*) as count FROM ebooks WHERE uploaded_by = ?', [req.user.id]);

  res.json({
    user,
    stats: {
      purchased: purchases ? purchases.count : 0,
      saved: library ? library.count : 0,
      published: published ? published.count : 0
    }
  });
});

module.exports = router;

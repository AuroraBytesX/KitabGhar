/**
 * server.js - Main entry point for KitabGhar backend.
 * Initializes SQLite DB & open-source book files, applies security headers,
 * serves frontend static pages & uploads, and mounts REST API routes.
 */
const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDB } = require('./db');
const authRoutes = require('./routes/auth');
const bookRoutes = require('./routes/books');
const libraryRoutes = require('./routes/library');
const discoverRoutes = require('./routes/discover');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Baseline HTTP security headers (pair with HTTPS/TLS reverse proxy in production)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Serve uploaded ebook files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Serve frontend
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// API routes
app.use('/api/auth', authRoutes);
app.use('/api', bookRoutes);
app.use('/api', libraryRoutes);
app.use('/api', discoverRoutes);

// Health check
app.get('/api/health', (req, res) =>
  res.json({
    status: 'ok',
    app: 'KitabGhar',
    database: 'sqlite (MySQL schema available in database/schema.mysql.sql)'
  })
);

// Fallback to frontend index
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});

async function start() {
  try {
    await initDB();
    app.listen(PORT, () => {
      console.log(`\nKitabGhar (Ebook Management System) running at http://localhost:${PORT}`);
      console.log('Demo accounts:');
      console.log('  Admin:  admin@kitabghar.com  / admin123');
      console.log('  Author: author@kitabghar.com / author123');
      console.log('  Reader: user@kitabghar.com   / user123\n');
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();

/**
 * db.js - SQLite database wrapper using sql.js (pure JS/WASM, no native build).
 * Responsible for: loading/creating the DB file, applying schema & migrations,
 * seeding default users/categories/open-source books, and exposing query helpers.
 */
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const bcrypt = require('bcryptjs');
const { ALL_SEED_BOOKS, ensureBookFiles } = require('./seedData');

const DB_PATH = path.join(__dirname, '..', 'database', 'kitabghar.db');
const SCHEMA_PATH = path.join(__dirname, '..', 'database', 'schema.sql');

let db;

function ensureEbooksColumns() {
  const cols = all('PRAGMA table_info(ebooks)').map((c) => c.name);
  const additions = [
    ['price', 'REAL NOT NULL DEFAULT 0'],
    ['is_open_source', 'INTEGER NOT NULL DEFAULT 1'],
    ['cover_color', "TEXT DEFAULT '#1E3A5F'"],
    ['published_year', "TEXT DEFAULT ''"],
    ['pages', 'INTEGER DEFAULT 0'],
    ['source_type', "TEXT DEFAULT 'local'"],
    ['external_id', "TEXT DEFAULT ''"],
    ['external_url', "TEXT DEFAULT ''"]
  ];
  for (const [col, def] of additions) {
    if (!cols.includes(col)) {
      db.run(`ALTER TABLE ebooks ADD COLUMN ${col} ${def}`);
    }
  }
}

function seedDefaultUsers() {
  const defaults = [
    ['Admin', 'admin@kitabghar.com', 'admin123', 'admin'],
    ['Aarav Sen (Author)', 'author@kitabghar.com', 'author123', 'author'],
    ['Demo Reader', 'user@kitabghar.com', 'user123', 'user']
  ];
  for (const [name, email, plainPass, role] of defaults) {
    const existing = get('SELECT id FROM users WHERE email = ?', [email]);
    if (!existing) {
      const hash = bcrypt.hashSync(plainPass, 10);
      db.run('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)', [
        name,
        email,
        hash,
        role
      ]);
    }
  }
}

function seedOpenSourceCatalog() {
  ensureBookFiles();
  const totalBooks = get('SELECT COUNT(*) as count FROM ebooks');
  const hasFullClassic = get("SELECT id FROM ebooks WHERE file_path = 'pg-1342-pride-and-prejudice.txt'");

  const authorUser = get("SELECT id FROM users WHERE role = 'author' LIMIT 1");
  const adminUser = get("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  const uploaderId = authorUser ? authorUser.id : adminUser ? adminUser.id : null;

  // Upgrade away from old short synthetic placeholders so real full-length books are shown
  if (totalBooks && totalBooks.count > 0 && !hasFullClassic) {
    db.run('DELETE FROM reviews');
    db.run('DELETE FROM purchases');
    db.run('DELETE FROM library');
    db.run("DELETE FROM ebooks WHERE source_type = 'local' OR source_type IS NULL");
  }

  for (const book of ALL_SEED_BOOKS) {
    const fileFullPath = require('path').join(__dirname, 'uploads', book.file_path);
    if (!require('fs').existsSync(fileFullPath)) continue;

    const exists = get('SELECT id FROM ebooks WHERE file_path = ?', [book.file_path]);
    if (!exists) {
      db.run(
        `INSERT INTO ebooks
          (title, author, category_id, description, price, is_open_source, cover_color, published_year, pages, source_type, external_id, external_url, file_path, cover_url, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          book.title,
          book.author,
          book.category_id,
          book.description,
          book.price,
          book.is_open_source,
          book.cover_color,
          book.published_year,
          book.pages,
          book.gutenberg_id ? 'gutendex' : 'local',
          book.gutenberg_id ? String(book.gutenberg_id) : '',
          book.gutenberg_id ? `https://www.gutenberg.org/ebooks/${book.gutenberg_id}` : '',
          book.file_path,
          book.cover_url || '',
          uploaderId
        ]
      );
    }
  }
}

async function initDB() {
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  const schema = fs.readFileSync(SCHEMA_PATH, 'utf-8');
  db.run(schema);

  ensureEbooksColumns();
  seedDefaultUsers();
  seedOpenSourceCatalog();

  save();
  return db;
}

function save() {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

function all(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function get(sql, params = []) {
  const rows = all(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

function run(sql, params = []) {
  db.run(sql, params);
  save();
  const res = get('SELECT last_insert_rowid() as id');
  return res ? res.id : null;
}

module.exports = { initDB, all, get, run, save };

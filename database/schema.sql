-- KitabGhar (Ebook Management System) - SQLite Schema
-- Portable to MySQL (see database/schema.mysql.sql for MySQL 8+ DDL).

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    email       TEXT NOT NULL UNIQUE,
    password    TEXT NOT NULL,                 -- bcrypt hash
    role        TEXT NOT NULL DEFAULT 'user',  -- 'user' | 'author' | 'admin'
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categories (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE,
    description TEXT
);

CREATE TABLE IF NOT EXISTS ebooks (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    title          TEXT NOT NULL,
    author         TEXT NOT NULL,
    category_id    INTEGER,
    description    TEXT,
    price          REAL NOT NULL DEFAULT 0,       -- 0 = Free Open Source, >0 = Paid Edition (INR)
    is_open_source INTEGER NOT NULL DEFAULT 1,    -- 1 = Open Source / Public Domain
    cover_color    TEXT DEFAULT '#1E3A5F',        -- Editorial spine/cover accent color
    published_year TEXT DEFAULT '',
    pages          INTEGER DEFAULT 0,
    source_type    TEXT DEFAULT 'local',          -- 'local' | 'gutendex' | 'openlibrary'
    external_id    TEXT DEFAULT '',
    external_url   TEXT DEFAULT '',
    file_path      TEXT,                          -- stored filename in /backend/uploads
    cover_url      TEXT,                          -- optional external/static cover image URL
    uploaded_by    INTEGER,
    created_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(id),
    FOREIGN KEY (uploaded_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS reviews (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    ebook_id    INTEGER NOT NULL,
    rating      INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment     TEXT,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (ebook_id) REFERENCES ebooks(id)
);

CREATE TABLE IF NOT EXISTS purchases (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id         INTEGER NOT NULL,
    ebook_id        INTEGER NOT NULL,
    amount          REAL NOT NULL DEFAULT 0,
    currency        TEXT NOT NULL DEFAULT 'INR',
    payment_method  TEXT NOT NULL DEFAULT 'demo_upi',
    transaction_ref TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'completed',
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, ebook_id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (ebook_id) REFERENCES ebooks(id)
);

CREATE TABLE IF NOT EXISTS library (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id          INTEGER NOT NULL,
    ebook_id         INTEGER NOT NULL,
    progress_percent INTEGER NOT NULL DEFAULT 0,
    last_chapter     INTEGER NOT NULL DEFAULT 0,
    is_saved         INTEGER NOT NULL DEFAULT 1,
    updated_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, ebook_id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (ebook_id) REFERENCES ebooks(id)
);

-- Default categories including Fiction, Sci-Fi, Anime & Light Novels, and Fan-Fiction
INSERT OR IGNORE INTO categories (id, name, description) VALUES
    (1, 'Technology', 'Programming, algorithms, databases, and software systems'),
    (2, 'Science', 'Physics, biology, cosmology, and natural sciences'),
    (3, 'Fiction', 'Literary classics, novels, and timeless stories'),
    (4, 'Education', 'Open textbooks, mathematics, and study guides'),
    (5, 'Self-Help', 'Stoic wisdom, focus, and personal mastery'),
    (6, 'Sci-Fi & Fantasy', 'Speculative worlds, time travel, and gothic science'),
    (7, 'Mystery & Thriller', 'Detective fiction, suspense, and classic mysteries'),
    (8, 'Philosophy', 'Ethics, governance, and classical thought'),
    (9, 'Anime & Light Novels', 'Light novels, anime story arcs, isekai, and slice-of-life tales'),
    (10, 'Fan-Fiction', 'Community-written spin-offs, alternate universes, and lore expansions');

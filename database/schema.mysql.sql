-- KitabGhar (Ebook Management System) - MySQL 8+ Production Schema

CREATE DATABASE IF NOT EXISTS kitabghar CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE kitabghar;

CREATE TABLE IF NOT EXISTS users (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(120) NOT NULL,
    email       VARCHAR(190) NOT NULL UNIQUE,
    password    VARCHAR(255) NOT NULL,
    role        ENUM('user', 'author', 'admin') NOT NULL DEFAULT 'user',
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS categories (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,
    description TEXT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ebooks (
    id             INT AUTO_INCREMENT PRIMARY KEY,
    title          VARCHAR(255) NOT NULL,
    author         VARCHAR(180) NOT NULL,
    category_id    INT NULL,
    description    TEXT,
    price          DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    is_open_source TINYINT(1) NOT NULL DEFAULT 1,
    cover_color    VARCHAR(20) DEFAULT '#1E3A5F',
    published_year VARCHAR(16) DEFAULT '',
    pages          INT DEFAULT 0,
    source_type    VARCHAR(30) DEFAULT 'local',
    external_id    VARCHAR(100) DEFAULT '',
    external_url   VARCHAR(500) DEFAULT '',
    file_path      VARCHAR(255) NULL,
    cover_url      VARCHAR(500) NULL,
    uploaded_by    INT NULL,
    created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_ebooks_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
    CONSTRAINT fk_ebooks_uploader FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reviews (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    user_id     INT NOT NULL,
    ebook_id    INT NOT NULL,
    rating      TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment     TEXT,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_user_ebook_review (user_id, ebook_id),
    CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_reviews_ebook FOREIGN KEY (ebook_id) REFERENCES ebooks(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchases (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    user_id         INT NOT NULL,
    ebook_id        INT NOT NULL,
    amount          DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    currency        VARCHAR(10) NOT NULL DEFAULT 'INR',
    payment_method  VARCHAR(40) NOT NULL DEFAULT 'demo_upi',
    transaction_ref VARCHAR(80) NOT NULL,
    status          VARCHAR(30) NOT NULL DEFAULT 'completed',
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_user_ebook_purchase (user_id, ebook_id),
    CONSTRAINT fk_purchases_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_purchases_ebook FOREIGN KEY (ebook_id) REFERENCES ebooks(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS library (
    id               INT AUTO_INCREMENT PRIMARY KEY,
    user_id          INT NOT NULL,
    ebook_id         INT NOT NULL,
    progress_percent TINYINT UNSIGNED NOT NULL DEFAULT 0,
    last_chapter     INT NOT NULL DEFAULT 0,
    is_saved         TINYINT(1) NOT NULL DEFAULT 1,
    updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_user_ebook_library (user_id, ebook_id),
    CONSTRAINT fk_library_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_library_ebook FOREIGN KEY (ebook_id) REFERENCES ebooks(id) ON DELETE CASCADE
) ENGINE=InnoDB;

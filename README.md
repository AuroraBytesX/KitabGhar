# KitabGhar — Ebook Management System

**KitabGhar** (*House of Books*) is a full-stack web-based digital library, ebook publishing, and storefront platform. It supports **Guest Readers**, **Registered Readers**, **Authors**, and **Administrators**, featuring an in-browser chapter reader, on-demand PDF book export, Light/Dark mode, and live open-source & commercial book APIs.

---

## 1. Purpose of the Markdown Files in This Project
To keep the repository clean and easy to present, all documentation lives in just two files:
- **`README.md` (This File):** Your complete developer & viva quick-reference — explains the folder structure, languages used, database storage, why each external API was chosen, how Demo Checkout works, and how to run the project.
- **[PROJECT_REPORT.md](PROJECT_REPORT.md):** Formal college Software Engineering Project Report covering Objectives 1–4 (Problem Analysis, SRS, Data Modeling/Dictionary, UML Use Case / Class / Admin Activity Diagrams) and Objectives 6–11 (Requirement Analysis, Testing Summary, SCM & Risk Monitoring, CASE Tools, Unit/Integration Tests, and Future Development).

---

## 2. Clean Project File Structure
```text
EBook_System/
├── README.md                        # Project overview, file map, APIs, payment & run guide
├── PROJECT_REPORT.md                # Academic Software Engineering Project Report (Objectives 1–11)
├── database/
│   ├── schema.sql                   # SQLite schema executed automatically on server start
│   ├── schema.mysql.sql             # MySQL 8+ DDL for production database migration
│   └── kitabghar.db                 # Local SQLite database file (users, books, orders, library)
├── backend/
│   ├── package.json                 # Node.js dependencies & npm start script
│   ├── server.js                    # Express entry point, security headers, static + API routing
│   ├── db.js                        # sql.js SQLite wrapper, schema migration & auto-seeding
│   ├── seedData.js                  # 15 full-length classics & original books catalog definition
│   ├── middleware/
│   │   └── auth.js                  # JWT authentication & role checks (user / author / admin)
│   ├── routes/
│   │   ├── auth.js                  # Register, Login, and profile stats (/api/auth/*)
│   │   ├── books.js                 # Search, suggest, reader parser, PDF export, CRUD & reviews
│   │   ├── library.js               # Demo Checkout purchases, personal shelf, orders & admin stats
│   │   └── discover.js              # Live Project Gutenberg, Gutendex, Open Library & AniList APIs
│   └── uploads/                     # Stored ebook files (.txt / .pdf / .epub / .mobi)
└── frontend/
    ├── assets/
    │   └── logo.svg                 # Custom KitabGhar geometric SVG logo & browser favicon
    ├── css/
    │   └── style.css                # Responsive Polymer/frosted-glass styles + Light & Dark themes
    ├── js/
    │   ├── api.js                   # Fetch wrapper, JWT storage, navbar, SVG brand, search & theme helpers
    │   ├── main.js                  # Browse catalog, Gutendex/Open Library tabs, autocomplete & pagers
    │   ├── anime.js                 # Anime Light Novels & Fan-Fiction shelf + AniList explorer
    │   ├── book.js                  # Book details, Guest-to-Reader checkout modal & author reviews
    │   ├── reader.js                # Distraction-free chapter reader, themes, PDF download & end review
    │   ├── library.js               # Personal reading shelf, progress bars & purchase receipts
    │   ├── author.js                # Author Studio (in-browser Chapter Writer + file upload)
    │   └── admin.js                 # Admin Console (book moderation, genres, user roles & orders)
    ├── index.html                   # Home / Browse page (KitabGhar, Global Open-Source, Commercial Store)
    ├── anime.html                   # Custom Anime, Light Novels & Fan-Fiction wing
    ├── book.html                    # Book details & Demo Checkout page
    ├── reader.html                  # In-browser ebook reader
    ├── library.html                 # Reader's saved library & order history
    ├── author.html                  # Author Publishing Studio
    ├── admin.html                   # Platform Admin Console
    └── login.html                   # Unified Sign In / Create Account / Guest portal
```

---

## 3. Languages, Frameworks & Libraries Used
| Layer | Stack |
|-------|-------|
| **Frontend** | HTML5, CSS3 (Custom Responsive Variables + Light/Dark Themes), Vanilla JavaScript (`fetch` API), Inline/External SVG |
| **Backend** | Node.js (v22+), Express.js (`^4.21.0`), `multer` (file uploads), `pdfkit` (multi-page PDF export), `cors` |
| **Database** | **SQLite** via `sql.js` (zero-config WebAssembly SQL engine persisted to `database/kitabghar.db`), plus **MySQL 8+** DDL in `database/schema.mysql.sql` |
| **Security** | `bcryptjs` (salted password hashing, cost 10), `jsonwebtoken` (7-day JWT auth), role guards, HTTP security headers (`nosniff`, `SAMEORIGIN`, `Referrer-Policy`) |

---

## 4. Where User Emails & Passwords Are Saved
1. When a user signs up on `login.html` → **New Account**, `POST /api/auth/register` validates the email and password (min 6 chars).
2. `bcryptjs` hashes the password into an irreversible salted hash.
3. The account (`name`, `email`, `password_hash`, `role`) is saved in the **`users`** table inside **`database/kitabghar.db`**.
4. Login verifies the hash and issues a signed **JWT** stored in browser `localStorage`.

---

## 5. Why We Used Gutendex + Project Gutenberg, Open Library & AniList
Instead of paid or restricted APIs, KitabGhar integrates **100% free, zero-API-key public APIs**:
- **Why Gutendex + Project Gutenberg (`gutenberg.org`) instead of Google Books API or paid APIs?**
  - Google Books API mostly returns **restricted snippets/previews** and requires API keys/quotas.
  - **Gutendex (`gutendex.com/books/`)** provides free structured JSON access to **79,800+ public-domain books** with zero API key.
  - Because Gutendex's keyword `?search=` endpoint can be slow under heavy load, KitabGhar pairs Gutendex's fast catalog/topic browsing with **Project Gutenberg's direct search (`gutenberg.org/ebooks/search/`)** and plain-text mirror (`gutenberg.org/cache/epub/<id>/pg<id>.txt`), so searches like *"Meditations"* or *"Sherlock Holmes"* resolve in ~1.5 seconds and stream full unabridged chapters into the Reader and PDF exporter.
- **Why Open Library (`openlibrary.org`) for the Commercial Store?**
  - Free, no API key required, covers **millions of commercial books** with cover art, publishers, ISBNs, genre endpoints (`/subjects/*.json`), and direct links to external stores like Amazon.
- **Why AniList GraphQL (`graphql.anilist.co`) for the Anime & Fan-Fic Wing?**
  - Clean, fast, zero-auth GraphQL endpoint returning high-resolution Manga and Light Novel metadata, scores, and synopses.

---

## 6. How the Demo Payment Structure Works (and How to Add Real Payments)

### Current MVP Demo Checkout Flow
1. Books with `price = 0` are **Free Open Source** and open immediately for everyone (including Guests).
2. Paid editions (`price > 0`) enforce a server-side paywall in `backend/routes/books.js` (`hasBookAccess()`): Guests and non-owners only receive **Chapter 1** from `/api/books/:id/read`, and `/api/books/:id/download` returns `403`.
3. When a logged-in Reader clicks **Buy Full Edition** and completes **Demo Checkout** (`UPI / Card / NetBanking`), `POST /api/books/:id/purchase`:
   - Inserts a verified receipt row (`KG-DEMO-...`, amount, payment method, `status = 'completed'`) into the SQL **`purchases`** table (with `UNIQUE(user_id, ebook_id)` preventing double purchases).
   - Automatically adds the book to the **`library`** table and unlocks all chapters + PDF download immediately.

### Upgrading to Real Payments (Razorpay / Stripe) & Production MySQL + SSL
1. **Payments:** Install `razorpay` (or `stripe`) in `backend/`. Add `POST /api/payments/create-order` (reads authoritative `price` from SQL) and `POST /api/payments/verify` (verifies the gateway's `HMAC-SHA256` signature before setting `purchases.status = 'completed'`).
2. **MySQL:** Run `mysql -u root -p < database/schema.mysql.sql`, install `mysql2`, and swap the connection wrapper in `backend/db.js`.
3. **SSL/TLS:** Run Express behind **Nginx** or **Caddy** with a free **Let's Encrypt** HTTPS certificate so passwords, JWTs, and checkout requests are encrypted in transit.

---

## 7. What Works Right Now vs. Future Production Upgrades
- **Working Right Now:** Full-length classics (e.g., *Pride and Prejudice* 61 chapters, *Meditations*, *Sherlock Holmes*, *The Republic*, *Origin of Species*) + Tech/Education/Anime/Fan-Fic editions; live Project Gutenberg search/streaming/import; Open Library Commercial Store with working genres & pagination; AniList explorer; multi-page PDF export (`pdfkit`); multi-token search + live autocomplete suggestions + loading animations; Author Studio (browser Chapter Writer + file upload); Admin Console; Light/Dark Moon-Sun toggle; mobile/tablet/desktop responsiveness.
- **Simulated / Future:** Demo Checkout (no real money charged), zero-config local SQLite (ready for MySQL via `schema.mysql.sql`), local HTTP `localhost:3000` (needs reverse-proxy SSL in production).

---

## 8. How to Run
```bash
cd backend
npm install
npm start
```
Open **`http://localhost:3000`** in your browser.

### Demo Accounts (`login.html`)
| Role | Email | Password | Portal |
|------|-------|----------|--------|
| **Reader** | `user@kitabghar.com` | `user123` | Browse, Demo Checkout, My Library, Author Reviews |
| **Author** | `author@kitabghar.com` | `author123` | Author Studio (Write Chapters / Upload Files) |
| **Admin** | `admin@kitabghar.com` | `admin123` | Admin Console (Moderate Books, Genres, Users, Orders) |

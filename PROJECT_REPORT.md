# Software Engineering Project Report — KitabGhar (Ebook Management System)

> **Project Title:** KitabGhar — Web-Based Ebook Management, Publishing & Reading Platform  
> **Technology Stack:** HTML5, CSS3, Vanilla JS, Node.js, Express.js, SQLite (`sql.js`) / MySQL 8+ DDL, JWT, `bcryptjs`, `pdfkit`

---

## Objective 1: Problem Analysis and Project Planning

### 1.1 Problem Statement
In today’s digital era, the popularity of ebooks is rapidly increasing due to portability, instant accessibility, and cost-effectiveness compared to physical books. However, managing a growing digital library poses significant challenges for individual readers, authors, educational institutions, and publishers:
- Fragmented reading experiences (downloading raw files without chapter navigation, bookmarks, or progress tracking).
- Lack of unified role separation between **Guests**, **Registered Readers**, **Independent Authors**, and **Platform Administrators**.
- High friction in discovering both **open-source/public-domain literature** and **commercial/author-published editions** under one cohesive interface.

### 1.2 Project Scope & Objectives
- Design and implement a user-friendly, responsive web platform (**KitabGhar**) for browsing, searching, purchasing (via MVP Demo Checkout), reading, and publishing ebooks.
- Integrate external open-source and bookstore APIs (**Gutendex / Project Gutenberg**, **Open Library**, and **AniList**) alongside locally hosted author manuscripts.
- Provide dedicated modules: **Reader Library**, **In-Browser Reader + PDF Exporter**, **Author Studio**, **Admin Console**, and an **Anime, Light Novels & Fan-Fiction** wing.

### 1.3 Project Planning & Milestones
| Phase | Deliverable | Duration |
|-------|-------------|----------|
| Phase 1 | Problem Analysis, SRS & Database Schema Design | Week 1–2 |
| Phase 2 | Backend REST API, Auth (`JWT` + `bcrypt`), SQLite/MySQL Layer | Week 3–4 |
| Phase 3 | Frontend UI (Light/Dark, Responsive), Reader, Author & Admin Modules | Week 5–7 |
| Phase 4 | External API Integrations (Gutendex, Open Library, AniList) & PDF Export | Week 8 |
| Phase 5 | Unit, Integration, Performance & UAT Testing + Documentation | Week 9–10 |

---

## Objective 2: Software Requirement Specifications (SRS)

### 2.1 Overall Description
KitabGhar operates as a client-server web application:
- **Client Tier:** Browser-based SPA-style multi-page UI (`index.html`, `anime.html`, `book.html`, `reader.html`, `library.html`, `author.html`, `admin.html`, `login.html`).
- **Application Tier:** Node.js + Express REST API (`/api/*`) handling authentication, RBAC, catalog queries, Demo Checkout transactions, PDF generation (`pdfkit`), and external API proxying.
- **Data Tier:** Relational SQL database (`database/kitabghar.db` in SQLite; `database/schema.mysql.sql` for MySQL 8+) + file storage in `backend/uploads/`.

### 2.2 User Classes and Characteristics
1. **Guest:** Unauthenticated visitor who can browse the catalog, search external APIs, read free open-source books, and view Chapter 1 previews of paid editions.
2. **Customer / Reader (`user`):** Registered user who saves books to *My Library*, tracks chapter progress, unlocks paid editions via Demo Checkout, downloads full PDFs, and posts reviews on author-written manuscripts.
3. **Author (`author`):** Content creator with access to *Author Studio* to write multi-chapter stories in-browser or upload ebook files and set Free/Paid pricing.
4. **Administrator (`admin`):** System moderator who manages all catalog entries, adds genres, updates user roles, and audits store transactions.

---

## Objective 3: Data Modeling & Data Dictionary

### 3.1 Entity-Relationship Overview
```mermaid
erDiagram
    USERS ||--o{ EBOOKS : publishes
    CATEGORIES ||--o{ EBOOKS : classifies
    USERS ||--o{ PURCHASES : places
    EBOOKS ||--o{ PURCHASES : unlocked_by
    USERS ||--o{ LIBRARY : saves
    EBOOKS ||--o{ LIBRARY : tracked_in
    USERS ||--o{ REVIEWS : writes
    EBOOKS ||--o{ REVIEWS : receives
```

### 3.2 Data Dictionary

#### Table 1: `users` (Login & Account Details)
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `INT / INTEGER` | `PK, AUTO_INCREMENT` | Unique user identifier |
| `name` | `VARCHAR(120) / TEXT` | `NOT NULL` | Display name or pen name |
| `email` | `VARCHAR(190) / TEXT` | `NOT NULL, UNIQUE` | Registered email address |
| `password` | `VARCHAR(255) / TEXT` | `NOT NULL` | Salted `bcryptjs` hash |
| `role` | `ENUM('user','author','admin')` | `NOT NULL, DEFAULT 'user'` | Access control role |
| `created_at` | `TIMESTAMP / DATETIME` | `DEFAULT CURRENT_TIMESTAMP` | Registration timestamp |

#### Table 2: `categories` (Genres Table)
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `INT / INTEGER` | `PK, AUTO_INCREMENT` | Unique category ID |
| `name` | `VARCHAR(100) / TEXT` | `NOT NULL, UNIQUE` | Genre name (Fiction, Tech, Anime, etc.) |
| `description` | `TEXT` | `NULL` | Short genre summary |

#### Table 3: `ebooks` (eBook Catalog Table)
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `INT / INTEGER` | `PK, AUTO_INCREMENT` | Unique ebook identifier |
| `title` | `VARCHAR(255) / TEXT` | `NOT NULL` | Book title |
| `author` | `VARCHAR(180) / TEXT` | `NOT NULL` | Author name |
| `category_id` | `INT / INTEGER` | `FK -> categories(id)` | Associated genre |
| `description` | `TEXT` | `NULL` | Synopsis / blurb |
| `price` | `DECIMAL(10,2) / REAL` | `DEFAULT 0` | `0` = Free Open Source; `> 0` = Paid INR |
| `is_open_source` | `TINYINT(1) / INTEGER` | `DEFAULT 1` | Open-source license flag |
| `source_type` | `VARCHAR(30) / TEXT` | `DEFAULT 'local'` | `'local' \| 'gutendex' \| 'openlibrary'` |
| `file_path` | `VARCHAR(255) / TEXT` | `NULL` | Stored filename in `backend/uploads/` |
| `uploaded_by` | `INT / INTEGER` | `FK -> users(id)` | Creator/importer user ID |
| `created_at` | `TIMESTAMP / DATETIME` | `DEFAULT CURRENT_TIMESTAMP` | Publish timestamp |

#### Table 4: `purchases` & `library` (Customer Orders & Reading Shelf)
| Table | Key Columns | Constraints | Purpose |
|-------|-------------|-------------|---------|
| `purchases` | `id, user_id, ebook_id, amount, payment_method, transaction_ref, status` | `UNIQUE(user_id, ebook_id)` | Stores Demo Checkout receipts (`KG-DEMO-...`) and unlocks paid access |
| `library` | `id, user_id, ebook_id, progress_percent, last_chapter, is_saved` | `UNIQUE(user_id, ebook_id)` | Tracks saved shelf and chapter reading progress |

---

## Objective 4: Software Designing (UML Diagrams)

### 4.1 Use Case Diagram
```mermaid
flowchart LR
    Guest(["Guest Reader"])
    Reader(["Registered Reader"])
    Author(["Author"])
    Admin(["Administrator"])

    UC1["Browse & Search Catalog / APIs"]
    UC2["Read Open-Source Books & Ch.1 Previews"]
    UC3["Demo Checkout & Download Full PDF"]
    UC4["Manage My Library & Progress"]
    UC5["Post Review on Author Books"]
    UC6["Write / Upload Ebooks (Author Studio)"]
    UC7["Moderate Books, Genres, Users & Orders"]

    Guest --> UC1
    Guest --> UC2
    Reader --> UC1
    Reader --> UC2
    Reader --> UC3
    Reader --> UC4
    Reader --> UC5
    Author --> UC6
    Admin --> UC7
```

### 4.2 Class Diagram (Backend Domain Model)
```mermaid
classDiagram
    class User {
        +int id
        +string name
        +string email
        +string passwordHash
        +string role
        +register()
        +login()
    }
    class Ebook {
        +int id
        +string title
        +string author
        +float price
        +string sourceType
        +string filePath
        +parseChapters()
        +hasBookAccess(user)
        +generatePDF()
    }
    class Purchase {
        +int id
        +float amount
        +string paymentMethod
        +string transactionRef
        +string status
        +completeCheckout()
    }
    class LibraryItem {
        +int progressPercent
        +int lastChapter
        +boolean isSaved
        +syncProgress()
    }
    class Review {
        +int rating
        +string comment
        +upsertReview()
    }

    User "1" --> "*" Ebook : publishes
    User "1" --> "*" Purchase : makes
    Ebook "1" --> "*" Purchase : unlocks
    User "1" --> "*" LibraryItem : tracks
    User "1" --> "*" Review : writes
    Ebook "1" --> "*" Review : receives
```

### 4.3 Activity Diagram — Administrator
```mermaid
flowchart TD
    A(["Admin Login via /login.html"]) --> B{"Valid Admin JWT?"}
    B -- No --> A
    B -- Yes --> C["Open Admin Console (/admin.html)"]
    C --> D["View Stats: Books, Users, Orders, Demo Revenue"]
    C --> E["Create / Organize Genres"]
    C --> F["Moderate Catalog (Edit Price / Delete Book)"]
    C --> G["Update User Roles (Reader / Author / Admin)"]
    D & E & F & G --> H(["Persist Changes to SQLite/MySQL"])
```

---

## [Section 5: Prototype Model]
*(Reserved for student’s separate prototype model documentation as requested.)*

---

## Objective 6: Software Requirement Analysis

### 6.1 Project Phases & Deliverables
1. **Inception & Planning:** Problem statement, SRS, feasibility analysis.
2. **Database & API Engineering:** `schema.sql`, `schema.mysql.sql`, Express REST endpoints, JWT middleware.
3. **UI & Reader Implementation:** Polymer/glassmorphism CSS (`style.css`), Light/Dark toggle, Reader (`reader.html`), Author & Admin modules.
4. **Verification & Documentation:** Integration test suite, `README.md` (architecture, file map, API rationale, payment & MySQL guide), and `PROJECT_REPORT.md`.

### 6.2 Functional Requirements
- **FR1 (Authentication):** Email/password registration and login with role assignment (`user`, `author`, `admin`).
- **FR2 (Search, Autocomplete & Discovery):** Multi-token search across title, author, synopsis, and genre with type-ahead autocomplete suggestions (`/api/books/suggest`, `/api/discover/suggest`), animated loading indicators, and live discovery via Project Gutenberg, Gutendex, Open Library, and AniList.
- **FR3 (Access Control & Paywall):** Free books accessible to all; paid books limited to Chapter 1 preview until purchased.
- **FR4 (Reader & Export):** Multi-chapter reader with theme/font controls and full-book `.pdf` export via `pdfkit`.
- **FR5 (Publishing & Admin):** Authors publish manuscripts via direct text or file upload; Admins moderate books, genres, and user roles.

### 6.3 Non-Functional Requirements
- **Security:** `bcryptjs` password hashing, signed JWT expiry (`7d`), HTTP security headers (`nosniff`, `SAMEORIGIN`), TLS/HTTPS recommended in production.
- **Usability & Accessibility:** Light & Dark modes, responsive layout across mobile (`360px+`), tablet (`768px`), and desktop (`1200px+`).
- **Portability:** Zero-config `sql.js` SQLite runtime with MySQL 8+ DDL provided.

---

## Objective 7: Testing Phase Summary Report

### 7.1 Test Plan & Scenarios Summary
| Test ID | Module | Scenario | Expected Result | Status |
|---------|--------|----------|-----------------|--------|
| **TC-01** | Auth | Register & login Reader, Author, Admin | JWT issued, role-specific portal loaded | **PASS** |
| **TC-02** | Catalog | Fetch categories (`10`) & full-length books (`15`) | All books return with valid metadata & zero fake reviews | **PASS** |
| **TC-03** | Reader | Read free classic (*Pride and Prejudice*) | All `61` chapters parsed & readable | **PASS** |
| **TC-04** | Paywall | Read/download paid book as Guest | Reader limited to `1` preview chapter; download returns `403` | **PASS** |
| **TC-05** | Checkout | Complete Demo Checkout as Reader | Receipt `KG-DEMO-...` created; all chapters & PDF unlocked | **PASS** |
| **TC-06** | PDF Export | Request `/api/books/:id/download?format=pdf` | Valid multi-page `application/pdf` generated via `pdfkit` | **PASS** |
| **TC-07** | External APIs | Gutendex (`79,827`), Open Library (`91,805` Sci-Fi), AniList | Paginated results returned (`200 OK`) | **PASS** |
| **TC-08** | Author Studio | Publish multi-chapter book via direct text | Saved to `uploads/` & readable in `reader.html` | **PASS** |

### 7.2 Defect & Test Summary Report
- **Defects Found & Fixed During Testing:**
  1. Chapter parser matched divider lines (`===...===`) — fixed regex to `/^===\s+([^=\n]+?)\s+===$/gm`.
  2. Gutendex keyword search timed out (> 12s) — routed keyword queries to Open Library's `id_project_gutenberg` index (~1s) with curated fallback.
  3. Commercial Store genre chips used unquoted search queries — fixed using Open Library `/subjects/<slug>.json`.
- **Overall UAT Verdict:** All core modules pass functional, role-security, Light/Dark UI, and responsive checks.

---

## Objective 8: Software Configuration Management (SCM) & Risk Monitoring Summary

### 8.1 SCM Practices
- Structured repository separation (`backend/`, `frontend/`, `database/`), dependency locking via `backend/package-lock.json`, schema versioning (`schema.sql` & `schema.mysql.sql`), and environment-configurable secrets (`PORT`, `JWT_SECRET`).

### 8.2 Risk Monitoring Report
| Risk | Likelihood | Impact | Mitigation Implemented |
|------|------------|--------|------------------------|
| External API downtime / slow search | Medium | Medium | 10–12s timeouts, Open Library Gutenberg search fallback, curated offline fallback list |
| Unauthorized admin/paid access | Low | High | Server-side `authenticate`, `requireRole`, and `hasBookAccess` checks on every route |
| Payment gateway integration delay | High | Medium | Implemented full SQL-backed **Demo Checkout** placeholder + Razorpay/Stripe migration guide |
| Database portability issues | Low | Medium | Maintained clean relational DDL for both SQLite and MySQL 8+ |

---

## Objective 9: Study & Use of Design Phase CASE Tools
- **IDE & Code Editor:** Visual Studio Code (syntax checking, integrated terminal, REST API debugging).
- **Diagramming / Design CASE Tools:** Mermaid.js (UML Class, Use Case, Activity, and ER diagrams directly in Markdown) and browser DevTools (Responsive viewport testing + Light/Dark contrast inspection).
- **Database & API Testing Tools:** Node.js `fetch` automated verification scripts and SQLite CLI/inspection scripts.

---

## Objective 10: Unit Testing & Integration Testing Test Cases
- **Unit Testing:**
  - `parseChaptersFromText()`: Verified accurate chapter splitting for custom `=== Chapter ===` markers, Project Gutenberg `CHAPTER I..LXI` headings, and plain-text chunking.
  - `hasBookAccess(book, user)`: Verified free access (`price === 0`), owner/admin bypass, guest block (`false`), and post-purchase unlock (`true`).
  - `bcrypt` password verification & JWT role validation (`requireRole('admin')` rejecting `'user'` with `403`).
- **Integration Testing:**
  - Full `Register/Login → Browse → Read Ch.1 Preview → Demo Checkout → Read Full Book → Download PDF → Post Author Review` flow verified end-to-end against live Express + SQLite instance.

---

## Objective 11: Areas for Future Development (Theory)
1. **Live Payment Gateway & Subscriptions:** Integrate Razorpay/Stripe webhooks (`HMAC-SHA256` signature verification) and institutional/college library subscription tiers.
2. **Production MySQL Cluster & Cloud Storage:** Migrate `db.js` to a `mysql2` connection pool with read replicas and store uploaded PDFs/EPUBs in AWS S3 or Cloudflare R2 behind a CDN.
3. **SSL/TLS & OAuth 2.0:** Terminate TLS 1.3 via Nginx/Let's Encrypt and add Google OAuth ("Sign in with Google") for campus single sign-on.
4. **Native EPUB Rendering & Text-to-Speech:** Integrate `epub.js` for reflowable EPUB layouts and Web Speech API narration for accessible audio-assisted reading.
5. **AI-Assisted Semantic Search & Reading Analytics:** Vector embeddings over book synopses for natural-language book discovery and author engagement heatmaps.

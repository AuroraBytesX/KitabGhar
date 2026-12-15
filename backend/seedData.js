/**
 * seedData.js - Real full-length public-domain classics + rich multi-chapter open-source books.
 * Uses the cached unabridged Project Gutenberg texts in backend/uploads/ plus original
 * Tech, Education, Anime Light Novel & Fan-Fiction books.
 */
const fs = require('fs');
const path = require('path');

const UPLOAD_DIR = path.join(__dirname, 'uploads');

const FULL_GUTENBERG_CLASSICS = [
  {
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    category_id: 3, // Fiction
    price: 0,
    is_open_source: 1,
    cover_color: '#7C2D12',
    published_year: '1813',
    pages: 384,
    gutenberg_id: 1342,
    file_path: 'pg-1342-pride-and-prejudice.txt',
    cover_url: 'https://www.gutenberg.org/cache/epub/1342/pg1342.cover.medium.jpg',
    description: 'Complete unabridged classic novel following Elizabeth Bennet and Mr. Darcy across Regency England. Full 61 chapters free to read and download.'
  },
  {
    title: 'The Adventures of Sherlock Holmes',
    author: 'Arthur Conan Doyle',
    category_id: 7, // Mystery & Thriller
    price: 0,
    is_open_source: 1,
    cover_color: '#4A1D3D',
    published_year: '1892',
    pages: 312,
    gutenberg_id: 1661,
    file_path: 'pg-1661-sherlock-holmes.txt',
    cover_url: 'https://www.gutenberg.org/cache/epub/1661/pg1661.cover.medium.jpg',
    description: 'Complete 12-story detective collection featuring A Scandal in Bohemia, The Red-Headed League, The Speckled Band, and more.'
  },
  {
    title: 'The Hound of the Baskervilles',
    author: 'Arthur Conan Doyle',
    category_id: 7, // Mystery & Thriller
    price: 99,
    is_open_source: 1,
    cover_color: '#374151',
    published_year: '1902',
    pages: 248,
    gutenberg_id: 2852,
    file_path: 'pg-2852-hound-of-baskervilles.txt',
    cover_url: 'https://www.gutenberg.org/cache/epub/2852/pg2852.cover.medium.jpg',
    description: 'Annotated Mystery Edition: Sherlock Holmes and Dr. Watson investigate a generational curse across Dartmoor. Chapter 1 free; full novel unlocked via Demo Checkout.'
  },
  {
    title: 'Frankenstein; Or, The Modern Prometheus',
    author: 'Mary Wollstonecraft Shelley',
    category_id: 6, // Sci-Fi & Fantasy
    price: 0,
    is_open_source: 1,
    cover_color: '#1E3A5F',
    published_year: '1818',
    pages: 280,
    gutenberg_id: 84,
    file_path: 'pg-84-frankenstein.txt',
    cover_url: 'https://www.gutenberg.org/cache/epub/84/pg84.cover.medium.jpg',
    description: 'Unabridged foundational science-fiction novel exploring creation, ambition, and consequence across Arctic expeditions and Alpine laboratories.'
  },
  {
    title: 'The Time Machine',
    author: 'H. G. Wells',
    category_id: 6, // Sci-Fi & Fantasy
    price: 0,
    is_open_source: 1,
    cover_color: '#0F5C54',
    published_year: '1895',
    pages: 144,
    gutenberg_id: 35,
    file_path: 'pg-35-time-machine.txt',
    cover_url: 'https://www.gutenberg.org/cache/epub/35/pg35.cover.medium.jpg',
    description: 'Classic speculative novella following a Victorian scientist’s journey 800,000 years into Earth’s future.'
  },
  {
    title: "Alice's Adventures in Wonderland",
    author: 'Lewis Carroll',
    category_id: 3, // Fiction
    price: 0,
    is_open_source: 1,
    cover_color: '#0369A1',
    published_year: '1865',
    pages: 168,
    gutenberg_id: 11,
    file_path: 'pg-11-alice-wonderland.txt',
    cover_url: 'https://www.gutenberg.org/cache/epub/11/pg11.cover.medium.jpg',
    description: 'Complete illustrated classic of logic, whimsy, and unforgettable characters down the rabbit hole.'
  },
  {
    title: 'Dracula',
    author: 'Bram Stoker',
    category_id: 6, // Sci-Fi & Fantasy
    price: 149,
    is_open_source: 1,
    cover_color: '#881337',
    published_year: '1897',
    pages: 418,
    gutenberg_id: 345,
    file_path: 'pg-345-dracula.txt',
    cover_url: 'https://www.gutenberg.org/cache/epub/345/pg345.cover.medium.jpg',
    description: 'Complete epistolary gothic classic (27 chapters). Read Chapter 1 free or unlock the full annotated edition via Demo Checkout.'
  },
  {
    title: 'Meditations',
    author: 'Marcus Aurelius',
    category_id: 8, // Philosophy
    price: 0,
    is_open_source: 1,
    cover_color: '#57534E',
    published_year: '180 AD',
    pages: 224,
    gutenberg_id: 2680,
    file_path: 'pg-2680-meditations.txt',
    cover_url: 'https://www.gutenberg.org/cache/epub/2680/pg2680.cover.medium.jpg',
    description: 'Twelve books of Stoic philosophy written by the Roman Emperor on duty, resilience, focus, and inner calm.'
  },
  {
    title: 'The Art of War',
    author: 'Sun Tzu',
    category_id: 5, // Self-Help
    price: 0,
    is_open_source: 1,
    cover_color: '#92400E',
    published_year: 'Classical',
    pages: 196,
    gutenberg_id: 132,
    file_path: 'pg-132-art-of-war.txt',
    cover_url: 'https://www.gutenberg.org/cache/epub/132/pg132.cover.medium.jpg',
    description: 'Lionel Giles’ complete translation with commentary on strategy, preparation, adaptability, and leadership.'
  },
  {
    title: 'The Republic',
    author: 'Plato',
    category_id: 8, // Philosophy
    price: 0,
    is_open_source: 1,
    cover_color: '#1E3A5F',
    published_year: '375 BC',
    pages: 460,
    gutenberg_id: 1497,
    file_path: 'pg-1497-republic-plato.txt',
    cover_url: 'https://www.gutenberg.org/cache/epub/1497/pg1497.cover.medium.jpg',
    description: 'Benjamin Jowett’s unabridged translation examining justice, governance, education, and the Allegory of the Cave.'
  },
  {
    title: 'On the Origin of Species',
    author: 'Charles Darwin',
    category_id: 2, // Science
    price: 0,
    is_open_source: 1,
    cover_color: '#065F46',
    published_year: '1859',
    pages: 502,
    gutenberg_id: 1228,
    file_path: 'pg-1228-origin-of-species.txt',
    cover_url: 'https://www.gutenberg.org/cache/epub/1228/pg1228.cover.medium.jpg',
    description: 'Full 14-chapter landmark scientific treatise on natural selection, variation, adaptation, and the tree of life.'
  }
];

const ORIGINAL_OPEN_BOOKS = [
  {
    title: 'Foundations of Algorithms & SQL Systems',
    author: 'KitabGhar Open Press',
    category_id: 1, // Technology
    price: 0,
    is_open_source: 1,
    cover_color: '#1D4ED8',
    published_year: '2026',
    pages: 180,
    file_path: 'foundations-of-algorithms.txt',
    description: 'Open-source computer science reference covering asymptotic complexity, hash tables, B+Trees, graph traversal, REST APIs, and relational SQL schema design.',
    chapters: [
      {
        title: 'Chapter 1: Asymptotic Analysis & Data Structures',
        body: `Software performance starts with choosing the right data model before writing loops. Asymptotic notation (Big-O) captures how operations scale as input size N grows.\n\n1. Constant O(1): Array indexing and hash-table lookups when load factors stay below 0.75.\n2. Logarithmic O(log N): Binary search and balanced B+Tree index traversals inside SQL databases.\n3. Linearithmic O(N log N): Merge Sort, Timsort, and efficient comparison-based sorting.\n4. Quadratic O(N^2): Nested pair loops that become bottlenecks once tables pass tens of thousands of rows.\n\nWhen designing an ebook catalog, indexing title, author, and category_id keeps keyword searches responsive even as the library expands to tens of thousands of records.`
      },
      {
        title: 'Chapter 2: Relational Modeling (SQLite & MySQL)',
        body: `A sound relational schema eliminates redundant state and protects referential integrity with foreign keys.\n\n- users(id, name, email, password, role): Stores salted bcrypt hashes—never plaintext passwords.\n- ebooks(id, title, author, category_id, price, file_path, uploaded_by): Links each release to its genre and publisher.\n- purchases(user_id, ebook_id, transaction_ref, status): Enforces UNIQUE(user_id, ebook_id) so readers never pay twice for the same digital edition.\n- library(user_id, ebook_id, progress_percent, last_chapter): Tracks bookmarks and chapter completion cleanly across sessions.`
      },
      {
        title: 'Chapter 3: JWT Auth, TLS & Payment Webhooks',
        body: `Stateless APIs authenticate requests using signed JSON Web Tokens (JWT) transmitted in the Authorization Bearer header over HTTPS/TLS.\n\nFor commercial purchases, never mark an order paid solely from client-side JavaScript. Instead, compute the authoritative price on the backend, create an order via Razorpay or Stripe, verify the cryptographic HMAC signature on the server, and only then unlock the ebook asset.`
      }
    ]
  },
  {
    title: 'Calculus & Linear Algebra Primer',
    author: 'OpenSTEM Collective',
    category_id: 4, // Education
    price: 0,
    is_open_source: 1,
    cover_color: '#065F46',
    published_year: '2025',
    pages: 156,
    file_path: 'calculus-linear-algebra-primer.txt',
    description: 'Open academic textbook explaining vectors, matrices, eigenvalues, derivatives, and integrals for engineering and computer science students.',
    chapters: [
      {
        title: 'Chapter 1: Vectors, Dot Products & Similarity',
        body: `A vector in R^n represents both geometric magnitude-and-direction and structured feature arrays—such as reader ratings across book genres. The dot product a · b = sum(a_i * b_i) measures alignment.\n\nDividing by the product of vector norms gives cosine similarity, allowing recommendation systems to match readers with unread titles from genres they enjoy.`
      },
      {
        title: 'Chapter 2: Matrices, Transformations & Eigenvalues',
        body: `An m x n matrix represents a linear transformation preserving grid lines and the origin. Composing two transformations corresponds to matrix multiplication.\n\nEigenvectors identify directions that remain invariant up to scaling—forming the backbone of PageRank, dimensionality reduction (PCA), and structural engineering analysis.`
      },
      {
        title: 'Chapter 3: Derivatives & Integrals',
        body: `The derivative measures instantaneous rate of change (slope of the tangent), while the definite integral accumulates continuous quantities over an interval. Together, the Fundamental Theorem of Calculus connects optimization and area under a curve.`
      }
    ]
  },
  {
    title: 'Steel Lotus: Celestial Academy (Vol. 1)',
    author: 'Kenji Takahashi',
    category_id: 9, // Anime & Light Novels
    price: 0,
    is_open_source: 1,
    cover_color: '#881337',
    published_year: '2026',
    pages: 184,
    file_path: 'steel-lotus-academy.txt',
    description: 'Serialized Anime Light Novel: An unranked transfer cadet at an orbital resonance academy awakens a four-century-old lotus crest during entrance trials.',
    chapters: [
      {
        title: 'Episode 1: The Resonance Gate',
        body: `Cherry blossoms drifted sideways across the upper sky-bridge of Aether Academy as first-year cadets lined up before the obsidian Resonance Pillar. Almost every candidate carried sleek guild-forged gauntlets humming with condensed ether; Ren carried only an old brass hilt wrapped in faded indigo cloth.\n\n"Next—Ren Sato, Transfer Division," called Proctor Vance from the dais.\n\nWhen Ren placed his palm against the cold stone, the indicator crystal neither flashed standard silver nor burned crimson. Instead, a clear jade ring rippled outward across the courtyard, rattling every blade in the ranks and dimming the overhead lanterns for three breathless seconds.`
      },
      {
        title: 'Episode 2: Duel at Sector Seven',
        body: `"A calibration glitch," scoffed Kaito, top-ranked duelist of the Crimson Dorm, stepping onto the sparring circle with twin flame-edges drawn. The referee raised the amber flag.\n\nKaito lunged in a blinding crescent, confident the match would end in five seconds. Ren did not meet force with force; he tilted his brass hilt three degrees, catching the harmonic frequency of Kaito’s strike and redirecting the arc harmlessly into the barrier dome.\n\nBy the third exchange, the entire amphitheater had fallen silent. Ren wasn’t overpowering his opponent—he was reading the rhythm of the arena itself.`
      },
      {
        title: 'Episode 3: The Midnight Library Pact',
        body: `After curfew bells faded across the floating dormitories, archivist Hikari unlocked the third-tier vault beneath the clocktower and slid an iron-bound scroll across the oak table.\n\n"The Steel Lotus crest hasn’t answered a cadet in four hundred years," she said quietly, pointing to an ink diagram matching the jade ring from morning trials. "The outer orbital barrier is losing stability, Ren—and whoever sealed the Ninth Sector knew you would arrive before winter."`
      }
    ]
  },
  {
    title: 'Echoes Beyond Europa (Fan-Fiction)',
    author: 'Maya Lin (Fan Archive)',
    category_id: 10, // Fan-Fiction
    price: 0,
    is_open_source: 1,
    cover_color: '#0369A1',
    published_year: '2026',
    pages: 112,
    file_path: 'echoes-beyond-europa-fanfic.txt',
    description: 'Sci-Fi Fan-Fiction anthology set beneath Jupiter’s icy moon during a 72-hour radiation storm when deep-trench sonar harmonics begin answering back.',
    chapters: [
      {
        title: 'Chapter 1: Alternate Signal',
        body: `Three days after active sonar was locked down aboard Habitat Thalassa, technician Tariq stayed awake in the moonpool bay watching telemetry needles trace faint cyan ripples across the hydrophone display.\n\nOutside, twelve kilometers of shifting ice groaned under Jovian tidal pull. If the crystalline spires on the trench floor weren’t merely passive mineral records—what if they were tuned like giant tuning forks waiting for an acoustic handshake?`
      },
      {
        title: 'Chapter 2: The Choir in the Ice',
        body: `Routing his maintenance drone’s optical sensors into the upper dome dampeners, Tariq matched the station’s structural frequency to the prime-number harmonic rising from the abyss. Within minutes, the harsh metallic vibration along the geodesic glass softened into a steady, comforting hum—guiding Habitat Thalassa safely through the fiercest radiation storm of the decade.`
      }
    ]
  }
];

function formatBookFile(book) {
  const divider = '='.repeat(68);
  const header = [
    divider,
    `KITABGHAR OPEN-SOURCE DIGITAL EDITION`,
    `Title:    ${book.title}`,
    `Author:   ${book.author}`,
    `Year:     ${book.published_year}`,
    `License:  Open Source (CC-BY-4.0)`,
    divider,
    '',
    book.description,
    ''
  ].join('\n');

  const body = book.chapters
    .map((ch) => `=== ${ch.title} ===\n\n${ch.body}\n`)
    .join('\n');

  return `${header}\n${body}\n${divider}\nEnd of "${book.title}" — KitabGhar Digital Library\n`;
}

function ensureBookFiles() {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
  for (const book of ORIGINAL_OPEN_BOOKS) {
    const target = path.join(UPLOAD_DIR, book.file_path);
    if (!fs.existsSync(target)) {
      fs.writeFileSync(target, formatBookFile(book), 'utf-8');
    }
  }
}

const ALL_SEED_BOOKS = [...FULL_GUTENBERG_CLASSICS, ...ORIGINAL_OPEN_BOOKS];

module.exports = { ALL_SEED_BOOKS, FULL_GUTENBERG_CLASSICS, ORIGINAL_OPEN_BOOKS, ensureBookFiles };

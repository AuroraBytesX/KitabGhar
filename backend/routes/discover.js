/**
 * routes/discover.js - External Free Public APIs (Gutendex / Project Gutenberg, Open Library, AniList).
 * Allows searching & reading 70,000+ real open-source books live, discovering commercial paid editions,
 * and exploring Anime / Light Novels & Manga.
 */
const express = require('express');
const fs = require('fs');
const path = require('path');
const { all, get, run } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function pickTextUrl(formats = {}) {
  return (
    formats['text/plain; charset=utf-8'] ||
    formats['text/plain; charset=us-ascii'] ||
    formats['text/plain'] ||
    null
  );
}

function splitGutenbergChapters(rawText) {
  let clean = String(rawText || '').replace(/\r\n/g, '\n');
  // Strip Project Gutenberg header/footer boilerplate if present
  const startMatch = clean.match(/\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[\s\S]*?\*\*\*/i);
  if (startMatch) {
    clean = clean.slice(startMatch.index + startMatch[0].length);
  }
  const endMatch = clean.match(/\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK/i);
  if (endMatch) {
    clean = clean.slice(0, endMatch.index);
  }
  clean = clean.trim();

  // Split by common CHAPTER headings if present, otherwise clean ~3000-char sections
  const chapterRegex = /^(?:CHAPTER\s+[IVXLCDM0-9]+[^\n]*|Chapter\s+[0-9]+[^\n]*|LETTER\s+[0-9IVXLCDM]+[^\n]*)$/gm;
  const matches = [...clean.matchAll(chapterRegex)];

  if (matches.length >= 2) {
    const chapters = [];
    for (let i = 0; i < Math.min(matches.length, 40); i++) {
      const start = matches[i].index + matches[i][0].length;
      const end = i + 1 < matches.length ? matches[i + 1].index : clean.length;
      const body = clean.slice(start, end).trim();
      if (body.length > 40) {
        chapters.push({
          index: chapters.length,
          title: matches[i][0].trim(),
          content: body.slice(0, 22000)
        });
      }
    }
    if (chapters.length > 0) return chapters;
  }

  const paragraphs = clean.split(/\n{2,}/).filter((p) => p.trim());
  const sections = [];
  let buf = [];
  let len = 0;
  for (const p of paragraphs) {
    buf.push(p.trim());
    len += p.length;
    if (len >= 2800) {
      sections.push({ index: sections.length, title: `Section ${sections.length + 1}`, content: buf.join('\n\n') });
      buf = [];
      len = 0;
      if (sections.length >= 30) break;
    }
  }
  if (buf.length && sections.length < 30) {
    sections.push({ index: sections.length, title: `Section ${sections.length + 1}`, content: buf.join('\n\n') });
  }
  return sections.length ? sections : [{ index: 0, title: 'Text', content: clean.slice(0, 15000) }];
}

const GUTENDEX_FALLBACK = [
  { gutenberg_id: 1661, title: 'The Adventures of Sherlock Holmes', author: 'Arthur Conan Doyle', subjects: ['Detective and mystery stories', 'Fiction'], languages: ['en'], download_count: 68400 },
  { gutenberg_id: 1342, title: 'Pride and Prejudice', author: 'Jane Austen', subjects: ['Classic Fiction', 'Romance'], languages: ['en'], download_count: 95200 },
  { gutenberg_id: 84, title: 'Frankenstein; Or, The Modern Prometheus', author: 'Mary Wollstonecraft Shelley', subjects: ['Science fiction', 'Gothic fiction'], languages: ['en'], download_count: 82100 },
  { gutenberg_id: 11, title: "Alice's Adventures in Wonderland", author: 'Lewis Carroll', subjects: ['Fantasy fiction', 'Adventure'], languages: ['en'], download_count: 61500 },
  { gutenberg_id: 35, title: 'The Time Machine', author: 'H. G. Wells', subjects: ['Science fiction', 'Time travel'], languages: ['en'], download_count: 31200 },
  { gutenberg_id: 345, title: 'Dracula', author: 'Bram Stoker', subjects: ['Gothic fiction', 'Horror'], languages: ['en'], download_count: 48900 },
  { gutenberg_id: 2680, title: 'Meditations', author: 'Marcus Aurelius', subjects: ['Philosophy', 'Stoicism'], languages: ['en'], download_count: 39400 },
  { gutenberg_id: 132, title: 'The Art of War', author: 'Sun Tzu', subjects: ['Philosophy', 'Strategy'], languages: ['en'], download_count: 44100 },
  { gutenberg_id: 98, title: 'A Tale of Two Cities', author: 'Charles Dickens', subjects: ['Historical fiction', 'Classic'], languages: ['en'], download_count: 51300 },
  { gutenberg_id: 2701, title: 'Moby Dick; Or, The Whale', author: 'Herman Melville', subjects: ['Adventure', 'Classic Fiction'], languages: ['en'], download_count: 37800 }
];

function getGutenbergTextCandidates(gid, meta) {
  const candidates = [];
  if (meta && meta.formats) {
    const picked = pickTextUrl(meta.formats);
    if (picked) candidates.push(picked);
  }
  candidates.push(`https://www.gutenberg.org/cache/epub/${gid}/pg${gid}.txt`);
  candidates.push(`https://www.gutenberg.org/files/${gid}/${gid}-0.txt`);
  return [...new Set(candidates)];
}

async function fetchGutenbergText(gid, meta = null) {
  const urls = getGutenbergTextCandidates(gid, meta);
  for (const url of urls) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (r.ok) {
        const txt = await r.text();
        if (txt && txt.length > 200) return txt;
      }
    } catch {}
  }
  throw new Error('Could not download book text from Project Gutenberg mirrors');
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

async function searchProjectGutenbergDirect(query, page = 1, importedMap = new Map()) {
  const startIndex = (page - 1) * 25 + 1;
  const searchUrl = `https://www.gutenberg.org/ebooks/search/?query=${encodeURIComponent(query)}&start_index=${startIndex}`;
  const resp = await fetch(searchUrl, { signal: AbortSignal.timeout(10000) });
  if (!resp.ok) throw new Error('Project Gutenberg search returned ' + resp.status);
  const html = await resp.text();

  const itemRegex = /<li class="booklink">([\s\S]*?)<\/li>/g;
  const books = [];
  for (const match of html.matchAll(itemRegex)) {
    const block = match[1];
    const idMatch = block.match(/href="\/ebooks\/(\d+)"/);
    const titleMatch = block.match(/<span class="title">([\s\S]*?)<\/span>/);
    const authorMatch = block.match(/<span class="subtitle">([\s\S]*?)<\/span>/);
    const extraMatch = block.match(/<span class="extra">([\s\S]*?)<\/span>/);
    if (!idMatch || !titleMatch) continue;

    const gid = Number(idMatch[1]);
    const dlMatch = extraMatch ? extraMatch[1].match(/([\d,]+)\s*downloads?/i) : null;
    const downloads = dlMatch ? Number(dlMatch[1].replace(/,/g, '')) : 0;

    books.push({
      gutenberg_id: gid,
      title: decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, '')),
      author: decodeHtmlEntities((authorMatch ? authorMatch[1] : 'Public Domain Author').replace(/<[^>]+>/g, '')) || 'Public Domain Author',
      subjects: ['Project Gutenberg', 'Public Domain'],
      download_count: downloads,
      cover_url: `https://www.gutenberg.org/cache/epub/${gid}/pg${gid}.cover.medium.jpg`,
      text_url: `https://www.gutenberg.org/cache/epub/${gid}/pg${gid}.txt`,
      local_book_id: importedMap.get(String(gid)) || null
    });
  }

  const totalMatch = html.match(/Displaying results\s+\d+\s*[–-]\s*\d+\s+of\s+([\d,]+)/i);
  const total = totalMatch ? Number(totalMatch[1].replace(/,/g, '')) : books.length;
  const hasNext = html.includes(`start_index=${startIndex + 25}`) || books.length >= 25;

  return { books, total, hasNext };
}

// GET /api/discover/suggest?mode=gutendex|commercial|anime&q= - Fast autocomplete suggestions
router.get('/discover/suggest', async (req, res) => {
  const mode = req.query.mode || 'gutendex';
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json({ suggestions: [] });

  try {
    if (mode === 'gutendex') {
      const { books } = await searchProjectGutenbergDirect(q, 1);
      return res.json({
        suggestions: books.slice(0, 6).map((b) => ({
          id: b.gutenberg_id,
          title: b.title,
          author: b.author,
          meta: `Gutenberg #${b.gutenberg_id} · Free`
        }))
      });
    }

    if (mode === 'commercial') {
      const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=6&fields=key,title,author_name,first_publish_year`;
      const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
      const d = await r.json();
      return res.json({
        suggestions: (d.docs || []).slice(0, 6).map((x) => ({
          id: x.key,
          title: x.title,
          author: (x.author_name || []).slice(0, 2).join(', ') || 'Author',
          meta: x.first_publish_year ? `${x.first_publish_year} · Storefront` : 'Open Library Store'
        }))
      });
    }

    if (mode === 'anime') {
      const gql = `query ($s: String) { Page(page:1, perPage:6) { media(type:MANGA, isAdult:false, search:$s, sort:POPULARITY_DESC) { id title { english romaji } format } } }`;
      const r = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: gql, variables: { s: q } }),
        signal: AbortSignal.timeout(6000)
      });
      const d = await r.json();
      const media = (d.data && d.data.Page && d.data.Page.media) || [];
      return res.json({
        suggestions: media.map((m) => ({
          id: m.id,
          title: m.title.english || m.title.romaji,
          author: m.format,
          meta: `AniList · ${m.format}`
        }))
      });
    }
  } catch (err) {
    console.warn('Suggest error:', err.message);
  }
  res.json({ suggestions: [] });
});

// GET /api/discover/open-source?q=&topic=&page=1 (Project Gutenberg direct search + Gutendex browse)
router.get('/discover/open-source', async (req, res) => {
  const q = (req.query.q || '').trim();
  const topic = (req.query.topic || '').trim();
  const page = Math.max(1, Number(req.query.page || 1));

  const importedMap = new Map(
    all("SELECT id, external_id FROM ebooks WHERE source_type = 'gutendex'").map((r) => [String(r.external_id), r.id])
  );

  // Direct Project Gutenberg catalog search when user enters a title/author/topic keyword
  if (q) {
    try {
      const combinedQuery = topic ? `${q} ${topic}` : q;
      const { books, total, hasNext } = await searchProjectGutenbergDirect(combinedQuery, page, importedMap);
      return res.json({
        source: 'Project Gutenberg Live Search',
        total,
        page,
        hasNext,
        books
      });
    } catch (err) {
      console.warn('Direct Gutenberg search fallback:', err.message);
    }
  }

  try {
    const url = new URL('https://gutendex.com/books/');
    url.searchParams.set('page', String(page));
    if (topic) url.searchParams.set('topic', topic);

    const resp = await fetch(url.toString(), { signal: AbortSignal.timeout(12000) });
    if (!resp.ok) throw new Error('Gutendex API returned status ' + resp.status);
    const data = await resp.json();

    const books = (data.results || [])
      .map((b) => {
        const textUrl = pickTextUrl(b.formats);
        return {
          gutenberg_id: b.id,
          title: b.title,
          author: (b.authors || []).map((a) => a.name).join(', ') || 'Public Domain Author',
          subjects: (b.subjects || []).slice(0, 3),
          bookshelves: (b.bookshelves || []).slice(0, 2),
          languages: b.languages || ['en'],
          download_count: b.download_count || 0,
          cover_url: (b.formats && b.formats['image/jpeg']) || `https://www.gutenberg.org/cache/epub/${b.id}/pg${b.id}.cover.medium.jpg`,
          text_url: textUrl,
          epub_url: (b.formats && b.formats['application/epub+zip']) || '',
          local_book_id: importedMap.get(String(b.id)) || null
        };
      })
      .filter((b) => b.text_url);

    return res.json({
      source: 'Project Gutenberg (Gutendex API)',
      total: data.count || books.length,
      page,
      hasNext: Boolean(data.next),
      books
    });
  } catch (err) {
    console.warn('Gutendex slow/unreachable, serving curated Gutenberg index:', err.message);
    const term = q.toLowerCase();
    const topicTerm = topic.toLowerCase();
    const filtered = GUTENDEX_FALLBACK.filter((b) => {
      const matchQ = !term || b.title.toLowerCase().includes(term) || b.author.toLowerCase().includes(term);
      const matchT = !topicTerm || b.subjects.some((s) => s.toLowerCase().includes(topicTerm));
      return matchQ && matchT;
    }).map((b) => ({
      ...b,
      cover_url: `https://www.gutenberg.org/cache/epub/${b.gutenberg_id}/pg${b.gutenberg_id}.cover.medium.jpg`,
      text_url: `https://www.gutenberg.org/cache/epub/${b.gutenberg_id}/pg${b.gutenberg_id}.txt`,
      local_book_id: importedMap.get(String(b.gutenberg_id)) || null
    }));

    return res.json({
      source: 'Project Gutenberg (Offline Fallback)',
      total: filtered.length,
      page: 1,
      hasNext: false,
      books: filtered
    });
  }
});

async function ensureGutenbergBook(gid, userId, categoryId = 3) {
  const existing = get("SELECT id FROM ebooks WHERE source_type = 'gutendex' AND external_id = ?", [String(gid)]);
  if (existing) return { bookId: existing.id, alreadyExisted: true };

  let meta = null;
  try {
    const metaResp = await fetch(`https://gutendex.com/books/${gid}/`, { signal: AbortSignal.timeout(7000) });
    if (metaResp.ok) meta = await metaResp.json();
  } catch {}

  const fallback = GUTENDEX_FALLBACK.find((b) => b.gutenberg_id === gid);
  const rawText = await fetchGutenbergText(gid, meta);

  const chapters = splitGutenbergChapters(rawText);
  const formatted = chapters.map((c) => `=== ${c.title} ===\n\n${c.content}`).join('\n\n');
  const filename = `gutenberg-${gid}.txt`;
  fs.writeFileSync(path.join(UPLOAD_DIR, filename), formatted, 'utf-8');

  const title = String((meta && meta.title) || (fallback && fallback.title) || `Project Gutenberg #${gid}`).slice(0, 220);
  const author = (meta && (meta.authors || []).map((a) => a.name).join(', ')) || (fallback && fallback.author) || 'Public Domain';
  const subjects = ((meta && meta.subjects) || (fallback && fallback.subjects) || []).slice(0, 4).join(' • ');
  const coverUrl = (meta && meta.formats && meta.formats['image/jpeg']) || `https://www.gutenberg.org/cache/epub/${gid}/pg${gid}.cover.medium.jpg`;

  const bookId = run(
    `INSERT INTO ebooks
      (title, author, category_id, description, price, is_open_source, cover_color, published_year, pages, source_type, external_id, external_url, file_path, cover_url, uploaded_by)
     VALUES (?, ?, ?, ?, 0, 1, '#0F5C54', 'Public Domain', ?, 'gutendex', ?, ?, ?, ?, ?)`,
    [
      title,
      author,
      Number(categoryId) || 3,
      `Open-source edition from Project Gutenberg (#${gid}). ${subjects}`,
      Math.max(40, chapters.length * 14),
      String(gid),
      `https://www.gutenberg.org/ebooks/${gid}`,
      filename,
      coverUrl,
      userId || null
    ]
  );

  return { bookId, alreadyExisted: false };
}

// GET /api/discover/open-source/:gutenbergId/read - Read live Project Gutenberg book directly in Reader
router.get('/discover/open-source/:gutenbergId/read', async (req, res) => {
  try {
    const gid = Number(req.params.gutenbergId);
    let meta = null;
    try {
      const metaResp = await fetch(`https://gutendex.com/books/${gid}/`, { signal: AbortSignal.timeout(6000) });
      if (metaResp.ok) meta = await metaResp.json();
    } catch {}

    const fallback = GUTENDEX_FALLBACK.find((b) => b.gutenberg_id === gid);
    const rawText = await fetchGutenbergText(gid, meta);
    const chapters = splitGutenbergChapters(rawText);
    const existing = get("SELECT id FROM ebooks WHERE source_type = 'gutendex' AND external_id = ?", [String(gid)]);

    res.json({
      book: {
        id: gid,
        local_book_id: existing ? existing.id : null,
        title: (meta && meta.title) || (fallback && fallback.title) || `Project Gutenberg #${gid}`,
        author: (meta && (meta.authors || []).map((a) => a.name).join(', ')) || (fallback && fallback.author) || 'Public Domain',
        category_name: 'Project Gutenberg (Open Source)',
        price: 0,
        cover_color: '#0F5C54'
      },
      format: 'TXT (Live Gutenberg)',
      fullAccess: true,
      previewOnly: false,
      totalChapters: chapters.length,
      chapters
    });
  } catch (err) {
    console.error('Gutendex read error:', err.message);
    res.status(502).json({ message: 'Unable to stream book text right now: ' + err.message });
  }
});

// GET /api/discover/open-source/:gutenbergId/reviews - Read community reviews for a Gutenberg book
router.get('/discover/open-source/:gutenbergId/reviews', (req, res) => {
  const gid = String(req.params.gutenbergId);
  const existing = get("SELECT id FROM ebooks WHERE source_type = 'gutendex' AND external_id = ?", [gid]);
  if (!existing) return res.json({ bookId: null, reviews: [] });

  const reviews = all(
    `SELECT r.*, u.name as user_name
     FROM reviews r JOIN users u ON r.user_id = u.id
     WHERE r.ebook_id = ? ORDER BY r.created_at DESC`,
    [existing.id]
  );
  res.json({ bookId: existing.id, reviews });
});

// POST /api/discover/open-source/:gutenbergId/reviews - Review any live Gutenberg book (auto-indexes into catalog)
router.post('/discover/open-source/:gutenbergId/reviews', authenticate, async (req, res) => {
  try {
    const gid = Number(req.params.gutenbergId);
    const { rating, comment } = req.body;
    if (!gid) return res.status(400).json({ message: 'Invalid Gutenberg book ID' });
    if (!rating || Number(rating) < 1 || Number(rating) > 5) {
      return res.status(400).json({ message: 'Rating must be between 1 and 5' });
    }

    const { bookId } = await ensureGutenbergBook(gid, req.user.id, 3);
    const existingRev = get('SELECT id FROM reviews WHERE user_id = ? AND ebook_id = ?', [req.user.id, bookId]);
    if (existingRev) {
      run('UPDATE reviews SET rating = ?, comment = ?, created_at = CURRENT_TIMESTAMP WHERE id = ?', [
        Number(rating),
        comment || '',
        existingRev.id
      ]);
      return res.json({ message: 'Review updated and added to Recommendations!', bookId });
    }

    run('INSERT INTO reviews (user_id, ebook_id, rating, comment) VALUES (?, ?, ?, ?)', [
      req.user.id,
      bookId,
      Number(rating),
      comment || ''
    ]);
    res.status(201).json({ message: 'Review posted and featured in Recommendations!', bookId });
  } catch (err) {
    console.error('Gutenberg review error:', err.message);
    res.status(502).json({ message: 'Failed to save review: ' + err.message });
  }
});

// POST /api/discover/open-source/import - Save a Project Gutenberg book into local KitabGhar SQLite + uploads
router.post('/discover/open-source/import', authenticate, async (req, res) => {
  try {
    const { gutenberg_id, category_id } = req.body;
    const gid = Number(gutenberg_id);
    if (!gid) return res.status(400).json({ message: 'gutenberg_id is required' });

    const { bookId, alreadyExisted } = await ensureGutenbergBook(gid, req.user.id, category_id || 3);
    if (alreadyExisted) {
      return res.json({ message: 'Already in KitabGhar catalog', bookId });
    }
    res.status(201).json({ message: 'Imported open-source ebook into KitabGhar!', bookId });
  } catch (err) {
    console.error('Import error:', err.message);
    res.status(502).json({ message: 'Failed to import book: ' + err.message });
  }
});

// GET /api/discover/open-source/:gutenbergId/download?format=pdf|txt
router.get('/discover/open-source/:gutenbergId/download', async (req, res) => {
  try {
    const gid = Number(req.params.gutenbergId);
    let meta = null;
    try {
      const metaResp = await fetch(`https://gutendex.com/books/${gid}/`, { signal: AbortSignal.timeout(6000) });
      if (metaResp.ok) meta = await metaResp.json();
    } catch {}
    const fallback = GUTENDEX_FALLBACK.find((b) => b.gutenberg_id === gid);
    const title = (meta && meta.title) || (fallback && fallback.title) || `Project_Gutenberg_${gid}`;
    const author = (meta && (meta.authors || []).map((a) => a.name).join(', ')) || (fallback && fallback.author) || 'Public Domain';
    const rawText = await fetchGutenbergText(gid, meta);

    if (req.query.format === 'pdf') {
      const PDFDocument = require('pdfkit');
      const chapters = splitGutenbergChapters(rawText);
      const safeName = title.replace(/[^a-z0-9-_ ]/gi, '').trim().replace(/\s+/g, '_') || 'ebook';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"`);
      const doc = new PDFDocument({ margin: 56, size: 'A4' });
      doc.pipe(res);
      doc.fontSize(22).font('Times-Bold').text(title, { align: 'center' });
      doc.moveDown(0.6);
      doc.fontSize(13).font('Times-Roman').text(`by ${author}`, { align: 'center' });
      doc.moveDown(0.4);
      doc.fontSize(10).fillColor('#555555').text('KitabGhar Open-Source Edition (Project Gutenberg)', { align: 'center' });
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

    const safeName = title.replace(/[^a-z0-9-_ ]/gi, '').trim().replace(/\s+/g, '_') || 'ebook';
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.txt"`);
    res.send(rawText);
  } catch (err) {
    res.status(502).json({ message: 'Unable to download book: ' + err.message });
  }
});

// GET /api/discover/commercial?q=&subject=&page=1 - Search millions of commercial bookstore editions via Open Library
router.get('/discover/commercial', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    const subject = (req.query.subject || '').trim();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = 20;

    const importedMap = new Map(
      all("SELECT id, external_id FROM ebooks WHERE source_type = 'openlibrary'").map((r) => [String(r.external_id), r.id])
    );

    // Fast genre browsing using Open Library's /subjects/<slug>.json endpoint
    if (subject && !q) {
      const offset = (page - 1) * limit;
      const subjUrl = `https://openlibrary.org/subjects/${encodeURIComponent(subject)}.json?limit=${limit}&offset=${offset}`;
      const resp = await fetch(subjUrl, { signal: AbortSignal.timeout(10000) });
      if (!resp.ok) throw new Error('Open Library subject returned ' + resp.status);
      const data = await resp.json();

      const books = (data.works || []).map((w, idx) => {
        const workId = String(w.key || idx).replace('/works/', '');
        const coverUrl = w.cover_id ? `https://covers.openlibrary.org/b/id/${w.cover_id}-M.jpg` : '';
        const author = (w.authors || []).map((a) => a.name).slice(0, 2).join(', ') || 'Commercial Author';
        const suggestedPrice = [199, 249, 299, 349, 399, 449][idx % 6];
        return {
          external_id: workId,
          title: w.title,
          author,
          published_year: w.first_publish_year ? String(w.first_publish_year) : '',
          publisher: (data.name || subject).replace(/_/g, ' '),
          pages: 240 + (idx * 17) % 180,
          subjects: (w.subject || []).slice(0, 3),
          cover_url: coverUrl,
          suggested_price: suggestedPrice,
          openlibrary_url: `https://openlibrary.org${w.key || ''}`,
          amazon_search_url: `https://www.amazon.in/s?k=${encodeURIComponent(w.title + ' ' + author)}`,
          local_book_id: importedMap.get(workId) || null
        };
      });

      return res.json({
        source: 'Open Library Storefront',
        total: data.work_count || books.length,
        page,
        hasNext: page * limit < (data.work_count || 0),
        books
      });
    }

    // Keyword search or All Store Genres default query
    const apiUrl = new URL('https://openlibrary.org/search.json');
    if (q && subject) {
      apiUrl.searchParams.set('q', `${q} subject:"${subject.replace(/_/g, ' ')}"`);
    } else if (q) {
      apiUrl.searchParams.set('q', q);
    } else {
      apiUrl.searchParams.set('q', 'first_publish_year:[2012 TO 2026]');
      apiUrl.searchParams.set('sort', 'editions');
    }
    apiUrl.searchParams.set('limit', String(limit));
    apiUrl.searchParams.set('page', String(page));
    apiUrl.searchParams.set('fields', 'key,title,author_name,first_publish_year,cover_i,publisher,isbn,subject,number_of_pages_median');

    const resp = await fetch(apiUrl.toString(), { signal: AbortSignal.timeout(12000) });
    if (!resp.ok) throw new Error('Open Library returned ' + resp.status);
    const data = await resp.json();

    const books = (data.docs || []).map((d, idx) => {
      const workId = String(d.key || idx).replace('/works/', '');
      const coverUrl = d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '';
      const suggestedPrice = [199, 249, 299, 349, 399, 449][idx % 6];
      return {
        external_id: workId,
        title: d.title,
        author: (d.author_name || []).slice(0, 2).join(', ') || 'Unknown Author',
        published_year: d.first_publish_year ? String(d.first_publish_year) : '',
        publisher: (d.publisher || [])[0] || 'Commercial Press',
        pages: d.number_of_pages_median || 240,
        subjects: (d.subject || []).slice(0, 3),
        cover_url: coverUrl,
        suggested_price: suggestedPrice,
        openlibrary_url: `https://openlibrary.org${d.key || ''}`,
        amazon_search_url: `https://www.amazon.in/s?k=${encodeURIComponent(d.title + ' ' + ((d.author_name || [])[0] || ''))}`,
        local_book_id: importedMap.get(workId) || null
      };
    });

    res.json({
      source: 'Open Library Commercial Catalog',
      total: data.numFound || books.length,
      page,
      hasNext: page * limit < (data.numFound || 0),
      books
    });
  } catch (err) {
    console.error('OpenLibrary error:', err.message);
    res.status(502).json({ message: 'Could not reach Open Library right now.', books: [] });
  }
});

// POST /api/discover/commercial/import - Admin/Author adds a paid bookstore listing with sample preview
router.post('/discover/commercial/import', authenticate, requireRole('admin', 'author'), (req, res) => {
  const { external_id, title, author, published_year, pages, cover_url, price, category_id, description, external_url } = req.body;
  if (!title || !author) return res.status(400).json({ message: 'Title and author are required' });

  const existing = external_id
    ? get("SELECT id FROM ebooks WHERE source_type = 'openlibrary' AND external_id = ?", [String(external_id)])
    : null;
  if (existing) return res.json({ message: 'Already listed in KitabGhar store', bookId: existing.id });

  const cleanPrice = Math.max(49, Number(price || 299));
  const filename = `store-${Date.now()}-${Math.round(Math.random() * 1e6)}.txt`;
  const sampleText = [
    `=== Chapter 1: Storefront Preview (${title}) ===`,
    '',
    `Welcome to the KitabGhar preview edition of "${title}" by ${author}.`,
    '',
    description || 'Commercial storefront listing imported via Open Library metadata.',
    '',
    'This paid edition uses KitabGhar’s Demo Checkout placeholder so readers can preview Chapter 1 and simulate unlocking the listing in SQLite/MySQL.',
    '',
    '=== Chapter 2: Full Digital Access ===',
    '',
    'Demo Checkout completed! In production, this section delivers the publisher’s licensed EPUB/PDF asset after Razorpay/Stripe payment verification.'
  ].join('\n');

  fs.writeFileSync(path.join(UPLOAD_DIR, filename), sampleText, 'utf-8');

  const bookId = run(
    `INSERT INTO ebooks
      (title, author, category_id, description, price, is_open_source, cover_color, published_year, pages, source_type, external_id, external_url, file_path, cover_url, uploaded_by)
     VALUES (?, ?, ?, ?, ?, 0, '#1E3A5F', ?, ?, 'openlibrary', ?, ?, ?, ?, ?)`,
    [
      String(title).trim(),
      String(author).trim(),
      category_id ? Number(category_id) : 3,
      description || `Commercial edition by ${author}. Preview Chapter 1 or unlock via Demo Checkout.`,
      cleanPrice,
      published_year ? String(published_year) : '2025',
      pages ? Number(pages) : 240,
      external_id ? String(external_id) : '',
      external_url || '',
      filename,
      cover_url || '',
      req.user.id
    ]
  );

  res.status(201).json({ message: 'Added paid edition to KitabGhar Store!', bookId });
});

// GET /api/discover/anime?q=&genre=&page=1 - Live Anime / Light Novel / Manga catalog via AniList GraphQL
router.get('/discover/anime', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    const genre = (req.query.genre || '').trim();
    const format = req.query.format === 'NOVEL' ? 'NOVEL' : null;
    const page = Math.max(1, Number(req.query.page || 1));

    const query = `
      query ($page: Int, $search: String, $genre: String, $format: MediaFormat) {
        Page(page: $page, perPage: 16) {
          pageInfo { currentPage hasNextPage total }
          media(type: MANGA, isAdult: false, search: $search, genre: $genre, format: $format, sort: POPULARITY_DESC) {
            id
            title { romaji english }
            format
            chapters
            volumes
            averageScore
            genres
            description(asHtml: false)
            coverImage { large }
            siteUrl
          }
        }
      }
    `;

    const variables = {
      page,
      search: q || undefined,
      genre: genre || undefined,
      format: format || undefined
    };

    const resp = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(10000)
    });
    if (!resp.ok) throw new Error('AniList returned ' + resp.status);
    const json = await resp.json();
    const pageObj = (json.data && json.data.Page) || {};

    const items = (pageObj.media || []).map((m) => ({
      anilist_id: m.id,
      title: m.title.english || m.title.romaji,
      romaji: m.title.romaji,
      format: m.format,
      chapters: m.chapters,
      volumes: m.volumes,
      score: m.averageScore ? (m.averageScore / 10).toFixed(1) : 'N/A',
      genres: (m.genres || []).slice(0, 3),
      description: String(m.description || '').replace(/<[^>]+>/g, '').slice(0, 220),
      cover_url: (m.coverImage && m.coverImage.large) || '',
      site_url: m.siteUrl
    }));

    res.json({
      source: 'AniList Public GraphQL',
      page,
      hasNext: Boolean(pageObj.pageInfo && pageObj.pageInfo.hasNextPage),
      items
    });
  } catch (err) {
    console.error('AniList error:', err.message);
    res.status(502).json({ message: 'Could not reach AniList catalog right now.', items: [] });
  }
});

module.exports = router;

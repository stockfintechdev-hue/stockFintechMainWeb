/**
 * Bakes the latest market headlines and prices into src/data/*.json at build
 * time, so the HTML has real content for crawlers and for the first paint.
 *
 * In the browser the site then refreshes both from the live endpoints
 * (functions/api/news.js and functions/api/quotes.js), so they stay current
 * between builds.
 *
 * Failure handling: a dead feed or symbol is skipped, never fatal. If
 * everything fails, the existing JSON is kept and the build carries on.
 */

import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fetchNews, fetchQuotes } from './market-core.mjs';

const write = (file, data) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ fetchedAt: new Date().toISOString(), ...data }, null, 2) + '\n');
};

/* news */
const NEWS = join(process.cwd(), 'src/data/news.json');
console.log('[news] fetching market headlines');
const items = await fetchNews(console.log);
if (items.length) {
  write(NEWS, { items });
  console.log(`[news] wrote ${items.length} headlines to src/data/news.json`);
} else if (existsSync(NEWS)) {
  console.log('[news] every feed failed — keeping the existing news.json');
} else {
  write(NEWS, { items: [] });
  console.log('[news] every feed failed and no cache exists — wrote an empty set');
}

/* prices */
const QUOTES = join(process.cwd(), 'src/data/quotes.json');
const quotes = await fetchQuotes();
if (quotes.length) {
  write(QUOTES, { quotes });
  console.log(`[quotes] wrote ${quotes.length} prices to src/data/quotes.json`);
} else if (existsSync(QUOTES)) {
  console.log('[quotes] price fetch failed — keeping the existing quotes.json');
} else {
  write(QUOTES, { quotes: [] });
  console.log('[quotes] price fetch failed and no cache exists — wrote an empty set');
}

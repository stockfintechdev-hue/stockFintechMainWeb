// Cloudflare Pages Function: GET /api/quotes
// Index, currency, gold and crypto prices, cached at the edge for 60 seconds.
import { fetchQuotes } from '../../scripts/market-core.mjs';
import { cached } from '../../scripts/edge-cache.mjs';

export const onRequestGet = (context) =>
  cached(context, 60, async () => {
    const quotes = await fetchQuotes();
    return quotes.length ? { fetchedAt: new Date().toISOString(), quotes } : null;
  });

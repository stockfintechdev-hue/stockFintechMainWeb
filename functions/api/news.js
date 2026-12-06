// Cloudflare Pages Function: GET /api/news
// Live market headlines, cached at the edge for 10 minutes.
import { fetchNews } from '../../scripts/market-core.mjs';
import { cached } from '../../scripts/edge-cache.mjs';

export const onRequestGet = (context) =>
  cached(context, 600, async () => {
    const items = await fetchNews();
    return items.length ? { fetchedAt: new Date().toISOString(), items } : null;
  });

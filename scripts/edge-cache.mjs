// Shared helper for the /api functions: serve from Cloudflare's edge cache,
// and only call the upstream sources when the cached copy has expired, so
// visitors never hammer the news sites or Yahoo.

const headers = (ttl) => ({
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': `public, max-age=${ttl}`,
  'Access-Control-Allow-Origin': '*',
});

export async function cached(context, ttl, load) {
  const cache = caches.default;
  const key = new Request(new URL(context.request.url).origin + new URL(context.request.url).pathname);
  const hit = await cache.match(key);
  if (hit) return hit;

  const data = await load();
  if (!data) {
    return new Response(JSON.stringify({ error: 'Source unavailable' }), {
      status: 502,
      headers: { ...headers(0), 'Cache-Control': 'no-store' },
    });
  }
  const res = new Response(JSON.stringify(data), { headers: headers(ttl) });
  context.waitUntil(cache.put(key, res.clone()));
  return res;
}

/**
 * Market data shared by the build (scripts/fetch-*.mjs, Node) and the live
 * Cloudflare Pages Functions (functions/api/*.js, Workers runtime).
 *
 * No Node built-ins and no dependencies, so it runs in both places.
 */

/* --------------------------------- news ---------------------------------- */

export const MAX_ITEMS = 18;
const SNIPPET_LEN = 180;
const TIMEOUT_MS = 12000;

/*
 * Feeds that serve direct article links and real snippets.
 *
 * Deliberately excluded: Moneycontrol, Business Standard and NDTV Profit all
 * return 403 to non-browser clients, and Google News RSS only hands back
 * news.google.com redirect URLs rather than links to the publisher.
 */
export const FEEDS = [
  { source: 'Economic Times', url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms' },
  { source: 'LiveMint', url: 'https://www.livemint.com/rss/markets' },
  { source: 'Hindu BusinessLine', url: 'https://www.thehindubusinessline.com/markets/feeder/default.rss' },
  { source: 'ET Wealth', url: 'https://economictimes.indiatimes.com/wealth/invest/rssfeeds/837555174.cms' },
  { source: 'ET Mutual Funds', url: 'https://economictimes.indiatimes.com/mf/rssfeeds/359241701.cms' },
];

const strip = (s = '') =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d))
    .replace(/\s+/g, ' ')
    .trim();

const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? strip(m[1]) : '';
};

export function parseItems(xml, source) {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  const out = [];
  for (const b of blocks) {
    const title = tag(b, 'title');
    let link = tag(b, 'link');
    // Atom-style <link href="..."/> fallback
    if (!link) {
      const m = b.match(/<link[^>]*href=["']([^"']+)["']/i);
      if (m) link = m[1];
    }
    if (!title || !link || !/^https?:\/\//i.test(link)) continue;

    const raw = tag(b, 'pubDate') || tag(b, 'dc:date') || tag(b, 'published');
    const t = raw ? Date.parse(raw) : NaN;

    let snippet = tag(b, 'description');
    if (snippet.length > SNIPPET_LEN) {
      snippet = snippet.slice(0, SNIPPET_LEN).replace(/\s+\S*$/, '') + '…';
    }
    // Some feeds repeat the headline as the description — drop the noise.
    if (snippet && title.startsWith(snippet.replace(/…$/, '').slice(0, 40))) snippet = '';

    out.push({
      title,
      link,
      source,
      snippet,
      publishedAt: Number.isFinite(t) ? new Date(t).toISOString() : null,
    });
  }
  return out;
}

async function fetchWithTimeout(url, init = {}, ms = TIMEOUT_MS) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ac.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function getFeed({ url, source }, log) {
  try {
    const res = await fetchWithTimeout(url, {
      headers: {
        // Some outlets reject a bare fetch UA.
        'User-Agent': 'Mozilla/5.0 (compatible; StockFintechBot/1.0; +https://mystockfintech.com)',
        Accept: 'application/rss+xml, application/xml, text/xml, */*',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const items = parseItems(await res.text(), source);
    log?.(`  ok    ${source.padEnd(18)} ${String(items.length).padStart(3)} items`);
    return items;
  } catch (err) {
    log?.(`  skip  ${source.padEnd(18)} ${err.message}`);
    return [];
  }
}

/** Latest headlines from every feed, deduped, newest first. Never throws. */
export async function fetchNews(log) {
  const settled = await Promise.all(FEEDS.map((f) => getFeed(f, log)));
  let items = settled.flat();

  // Dedupe on a normalised headline — outlets syndicate the same story.
  const seen = new Set();
  items = items.filter((i) => {
    const k = i.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 70);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  items.sort((a, b) => {
    if (a.publishedAt && b.publishedAt) return b.publishedAt.localeCompare(a.publishedAt);
    if (a.publishedAt) return -1;
    if (b.publishedAt) return 1;
    return 0;
  });
  return items.slice(0, MAX_ITEMS);
}

/* -------------------------------- prices --------------------------------- */

/*
 * Yahoo Finance's public chart endpoint. Indian indices on it are close to
 * real time; treat everything as "may be delayed a few minutes".
 */
export const SYMBOLS = [
  { sym: 'NIFTY 50', yahoo: '^NSEI' },
  { sym: 'SENSEX', yahoo: '^BSESN' },
  { sym: 'BANK NIFTY', yahoo: '^NSEBANK' },
  { sym: 'FIN NIFTY', yahoo: 'NIFTY_FIN_SERVICE.NS' },
  { sym: 'NIFTY IT', yahoo: '^CNXIT' },
  { sym: 'USD/INR', yahoo: 'INR=X' },
  { sym: 'GOLD ($/oz)', yahoo: 'GC=F' },
  { sym: 'BTC/USD', yahoo: 'BTC-USD' },
  { sym: 'ETH/USD', yahoo: 'ETH-USD' },
];

const YAHOO_HOSTS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

async function getQuote({ sym, yahoo }) {
  for (const host of YAHOO_HOSTS) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(yahoo)}?interval=1d&range=1d`;
      const res = await fetchWithTimeout(url, { headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' } }, 8000);
      if (!res.ok) continue;
      const meta = (await res.json())?.chart?.result?.[0]?.meta;
      const px = meta?.regularMarketPrice;
      const prev = meta?.chartPreviousClose ?? meta?.previousClose;
      if (typeof px !== 'number' || typeof prev !== 'number' || !prev) continue;
      return {
        sym,
        px,
        chg: ((px - prev) / prev) * 100,
        at: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : null,
      };
    } catch {
      /* try the next host */
    }
  }
  return null;
}

/** Current quotes; symbols that fail are left out. Never throws. */
export async function fetchQuotes() {
  const rows = await Promise.all(SYMBOLS.map(getQuote));
  return rows.filter(Boolean);
}

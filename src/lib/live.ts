'use client';

import { useEffect, useState } from 'react';
import type { NewsData } from './news';
import rawQuotes from '@/data/quotes.json';

export type Quote = { sym: string; px: number; chg: number; at: string | null };
export type QuotesData = { fetchedAt: string; quotes: Quote[] };

/** Prices baked in at build time — shown until the live copy arrives. */
export const builtQuotes = rawQuotes as QuotesData;

/**
 * Fetches a live JSON endpoint (a Cloudflare Pages Function) and re-fetches it
 * every `everyMs` while the tab is visible. Until it answers — or if it ever
 * fails, e.g. during `next dev` where the functions don't run — the build-time
 * copy stays on screen.
 */
function useLive<T>(url: string, initial: T, everyMs: number, ok: (d: T) => boolean): T {
  const [data, setData] = useState(initial);
  useEffect(() => {
    let stop = false;
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await fetch(url, { headers: { Accept: 'application/json' } });
        if (!res.ok) return;
        const d = (await res.json()) as T;
        if (!stop && ok(d)) setData(d);
      } catch {
        /* keep what we have */
      }
    };
    load();
    const id = window.setInterval(load, everyMs);
    const onShow = () => load();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      stop = true;
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onShow);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, everyMs]);
  return data;
}

export const useLiveQuotes = () =>
  useLive<QuotesData>('/api/quotes', builtQuotes, 60_000, (d) => Array.isArray(d?.quotes) && d.quotes.length > 0);

export const useLiveNews = (initial: NewsData) =>
  useLive<NewsData>('/api/news', initial, 10 * 60_000, (d) => Array.isArray(d?.items) && d.items.length > 0);

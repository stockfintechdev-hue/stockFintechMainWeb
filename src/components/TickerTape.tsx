'use client';

import { useEffect, useState } from 'react';
import { m } from 'framer-motion';
import { useLiveQuotes } from '@/lib/live';

/**
 * Market strip: NIFTY, SENSEX, bank/fin/IT indices, USD/INR, gold and crypto.
 *
 * Shows the prices baked in at build time, then the live copy from
 * /api/quotes (a Cloudflare Pages Function over Yahoo Finance, cached 60 s),
 * refreshed every minute. Prices may be delayed by a few minutes.
 */

const fmt = (n: number) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const asOf = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(d);
};

export default function TickerTape() {
  const { quotes: rows } = useLiveQuotes();
  // Time of the latest NIFTY trade (falls back to the first symbol).
  const nifty = rows.find((r) => r.sym === 'NIFTY 50') ?? rows[0];
  const updated = asOf(nifty?.at);
  // "Live" only while the latest quote is recent (market open); otherwise say
  // when it's from. Worked out after mount so the static HTML always matches.
  const [now, setNow] = useState(0);
  useEffect(() => setNow(Date.now()), [rows]);
  const fresh = now > 0 && !!nifty?.at && now - new Date(nifty.at).getTime() < 20 * 60_000;

  if (!rows.length) return null;

  const doubled = [...rows, ...rows];

  return (
    <m.div
      initial={{ opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6 }}
      className="relative border-y border-line bg-surface/60"
    >
      <div className="container-x flex items-center gap-4 py-2.5">
        <span
          title={`Prices from Yahoo Finance, may be delayed.${updated ? ` As of ${updated} IST.` : ''}`}
          className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-2xs font-semibold uppercase tracking-[0.15em] ${
            fresh ? 'border-bull/25 bg-bull/10 text-bull' : 'border-line bg-card/50 text-muted'
          }`}
        >
          {fresh ? (
            <>
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-bull" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-bull" />
              </span>
              Live
            </>
          ) : (
            <>Close{updated ? ` · ${updated.replace(/,.*$/, '')}` : ''}</>
          )}
        </span>

        <div className="mask-edges min-w-0 flex-1 overflow-hidden">
          <div className="flex w-max animate-ticker gap-7 whitespace-nowrap will-change-transform">
            {doubled.map((r, i) => (
              <span key={i} className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-fg/90">{r.sym}</span>
                <span className="tnum text-muted">{fmt(r.px)}</span>
                <span
                  className={`tnum font-semibold ${r.chg >= 0 ? 'text-bull' : 'text-bear'}`}
                >
                  {r.chg >= 0 ? '▲' : '▼'} {Math.abs(r.chg).toFixed(2)}%
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </m.div>
  );
}

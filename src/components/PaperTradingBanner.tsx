import { site } from '@/lib/site';
import { Icon } from './Icons';

/** Slim site-wide strip under the header pointing students to the paper-trading site. */
export default function PaperTradingBanner() {
  const host = site.paperTrading.replace(/^https?:\/\//, '').replace(/\/$/, '');

  return (
    <a
      href={site.paperTrading}
      target="_blank"
      rel="noopener noreferrer"
      className="group block border-b border-line bg-bull/10 transition-colors hover:bg-bull/15"
    >
      <div className="container-x flex items-center justify-center gap-2 py-2.5 text-center text-xs sm:text-sm">
        <Icon.candles className="hidden h-4 w-4 shrink-0 text-bull sm:block" />
        <span className="text-fg">
          Practise trading with virtual money, no risk.{' '}
          <span className="font-semibold text-bull underline-offset-4 group-hover:underline">
            For paper trading, visit {host}
          </span>
        </span>
        <Icon.arrowRight className="h-3.5 w-3.5 shrink-0 text-bull transition-transform duration-200 group-hover:translate-x-0.5" />
      </div>
    </a>
  );
}

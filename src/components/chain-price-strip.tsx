import Link from "next/link";
import {
  chainRowLabel,
  formatChange,
  formatWeek,
  money,
  type ChainSummary,
} from "@/lib/chain-prices";

interface ChainPriceStripProps {
  summaries: readonly ChainSummary[];
  /** Heading level context: the strip is a section on home and /cities. */
  heading?: string;
}

/**
 * Compact "burger price by chain" cards: national average, the cheapest and
 * priciest city, and a link to the full city-by-city page. Renders nothing
 * when no chain has a publishable week.
 */
export function ChainPriceStrip({
  summaries,
  heading = "Chain Burger Prices",
}: ChainPriceStripProps) {
  if (summaries.length === 0) return null;
  return (
    <section
      aria-labelledby="chain-strip-heading"
      className="max-w-7xl mx-auto px-6 py-8"
    >
      <div className="flex items-baseline justify-between gap-4 mb-4">
        <h2
          id="chain-strip-heading"
          className="font-headline text-2xl text-ketchup dark:text-mustard"
        >
          {heading}
        </h2>
        <Link
          href="/prices#compare"
          className="text-xs text-ketchup dark:text-mustard hover:underline whitespace-nowrap"
        >
          Big Mac vs. ShackBurger
        </Link>
      </div>
      <div className="chain-pair">
        {summaries.map((s) => {
          const wow = s.wow?.pct ?? null;
          return (
            <Link
              key={s.chain.slug}
              href={`/prices/${s.chain.slug}`}
              className="chain-quote"
            >
              <p className="text-[10px] uppercase tracking-widest text-gray-400 font-medium mb-2">
                {s.chain.chain} · {s.chain.label} · Week of {formatWeek(s.weekOf)}
              </p>
              <p className="bpi-number text-3xl font-bold text-gray-900 dark:text-white">
                {money(s.average)}
                <span className="text-sm font-normal text-gray-400 ml-2">
                  avg, {s.cityCount} cities
                </span>
              </p>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
                {chainRowLabel(s)}
                {wow != null ? ` · ${formatChange(wow)} WoW` : ""}
              </p>
              <div className="chain-range"><span>{money(s.low)}</span><i><b style={{left:(s.high>s.low?(s.average-s.low)/(s.high-s.low)*100:50)+"%"}}/></i><span>{money(s.high)}</span></div>
              <p className="text-xs text-ketchup dark:text-mustard mt-3">
                Compare {s.chain.label} prices by city &rarr;
              </p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

import Link from "next/link";
import {
  formatInceptionDelta,
  formatInceptionPercent,
  formatTapeWeekWithYear,
} from "@/lib/city-readout";
import type {
  SinceTrackingBoardRow,
  SinceTrackingJoined,
} from "@/lib/since-tracking-board";

/**
 * Since Tracking Began board for /rankings.
 * Rows are already ranked (biggest percent gain since each city's own
 * first print leads). A city under eight prints is not ranked; it is
 * listed under the board as "Joined Mon D, YYYY".
 */
export function SinceTrackingBoard({
  rows,
  joined = [],
}: {
  rows: readonly SinceTrackingBoardRow[] | null;
  joined?: readonly SinceTrackingJoined[];
}) {
  if ((!rows || rows.length === 0) && joined.length === 0) return null;

  return (
    <section
      id="since-tracking-began"
      className="max-w-7xl mx-auto px-6 py-8 scroll-mt-32"
      aria-labelledby="since-tracking-began-heading"
    >
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-ketchup/10 dark:bg-mustard/10 flex items-center justify-center text-lg">
          📜
        </div>
        <div>
          <h2
            id="since-tracking-began-heading"
            className="font-headline text-2xl text-ketchup dark:text-mustard leading-none"
          >
            Since Tracking Began
          </h2>
          <p className="text-xs text-gray-400 mt-1">
            Each city&apos;s first print versus its latest. Biggest percent
            gain leads. Rank starts after 8 weekly prints.
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-grill-light rounded-3xl border border-gray-200 dark:border-grill-lighter overflow-hidden">
        {rows && rows.length > 0 ? (
        <>
        <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-100 dark:border-grill-lighter text-[10px] uppercase tracking-widest text-gray-400 font-medium md:hidden">
          <span className="w-6">#</span>
          <span className="flex-1">City</span>
          <span className="text-right">%</span>
        </div>
        <div className="hidden md:grid md:grid-cols-[2.5rem_minmax(0,1.4fr)_8.25rem_7.5rem_5.25rem_4.75rem] gap-3 px-6 py-3 border-b border-gray-100 dark:border-grill-lighter text-[10px] uppercase tracking-widest text-gray-400 font-medium">
          <span>#</span>
          <span>City</span>
          <span className="text-right">First</span>
          <span className="text-right">Latest</span>
          <span className="text-right">Change</span>
          <span className="text-right">%</span>
        </div>

        {rows.map((row) => (
          <Link
            key={row.slug}
            href={`/cities/${row.slug}`}
            className="flex items-center gap-3 px-4 py-3.5 border-b border-gray-50 dark:border-grill-lighter/50 last:border-b-0 hover:bg-gray-50 dark:hover:bg-grill transition-colors md:grid md:grid-cols-[2.5rem_minmax(0,1.4fr)_8.25rem_7.5rem_5.25rem_4.75rem] md:gap-3 md:px-6"
          >
            <span className="bpi-number w-6 text-sm font-bold text-gray-300 dark:text-gray-600 md:w-auto">
              {row.rank}
            </span>
            <span className="min-w-0 flex-1">
              <span className="font-medium text-sm text-gray-900 dark:text-white truncate block">
                {row.name}
                {row.state ? (
                  <span className="text-gray-400 dark:text-gray-500 ml-1">
                    {row.state}
                  </span>
                ) : null}
              </span>
              <span className="text-[11px] text-gray-400 md:hidden block">
                {money(row.first.bpi)}
                <span className="mx-1">·</span>
                {formatTapeWeekWithYear(row.first.weekOf)}
                <span className="mx-1">→</span>
                {money(row.latest.bpi)}
              </span>
              <span
                className={`text-[11px] md:hidden block ${deltaTone(row.delta)}`}
              >
                {formatInceptionDelta(row.delta)}
              </span>
            </span>
            <span className="hidden md:block text-right">
              <span className="bpi-number text-sm font-bold text-gray-900 dark:text-white block">
                {money(row.first.bpi)}
              </span>
              <span className="text-[11px] text-gray-400 block whitespace-nowrap">
                {formatTapeWeekWithYear(row.first.weekOf)}
              </span>
            </span>
            <span className="hidden md:block text-right">
              <span className="bpi-number text-sm font-bold text-gray-900 dark:text-white block">
                {money(row.latest.bpi)}
              </span>
              <span className="text-[11px] text-gray-400 block whitespace-nowrap">
                {formatTapeWeekWithYear(row.latest.weekOf)}
              </span>
            </span>
            <span
              className={`hidden md:block bpi-number text-sm font-bold text-right ${deltaTone(row.delta)}`}
            >
              {formatInceptionDelta(row.delta)}
            </span>
            <span
              className={`bpi-number text-sm font-bold text-right shrink-0 ${percentTone(row.changePct)}`}
            >
              {formatInceptionPercent(row.changePct)}
            </span>
          </Link>
        ))}
        </>
        ) : null}
        {joined.length > 0 ? (
          <ul className="border-t border-gray-100 dark:border-grill-lighter px-6 py-4 space-y-2">
            {joined.map((city) => (
              <li key={city.slug} className="flex items-baseline justify-between gap-3 text-sm">
                <Link
                  href={`/cities/${city.slug}`}
                  className="font-medium text-gray-900 dark:text-white hover:text-ketchup dark:hover:text-mustard"
                >
                  {city.name}
                  {city.state ? (
                    <span className="text-gray-400 dark:text-gray-500 ml-1">
                      {city.state}
                    </span>
                  ) : null}
                </Link>
                <span className="text-xs text-gray-400 whitespace-nowrap">{city.label}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

function money(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

/** Price up is red, price down is green. Same sign the printed label uses. */
function deltaTone(delta: number): string {
  return signedTone(Math.round(delta * 100));
}

function percentTone(changePct: number): string {
  return signedTone(Math.round(changePct * 10));
}

function signedTone(units: number): string {
  if (units > 0) return "text-negative dark:text-red-400";
  if (units < 0) return "text-lettuce dark:text-lettuce-light";
  return "text-gray-400";
}

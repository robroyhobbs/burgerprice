import { CITY_ROSTER } from "./city-roster";
import type { NationalBpiPoint } from "./types";

/**
 * Original ten cities — the basket that has printed since the week of
 * 2025-12-22. Cities with a launchWeek (the Dec 14, 2026 ten) are not in it.
 *
 * The printed national LEVEL stays the average of every city that printed
 * that week (getNationalBpiHistory). That level is not comparable across
 * the expansion: a new city's first print moves the average even when every
 * continuing city is unchanged.
 *
 * Week-over-week CHANGE uses only cities that printed in both weeks
 * (likeForLikeNationalChange). Long-run comparisons — since tracking began,
 * the Dec 22 one-year recap, and the history chart once a week’s city count
 * differs — use the Founding 10 series so the basket stays fixed.
 */
export const FOUNDING_CITY_SLUGS: readonly string[] = CITY_ROSTER.filter(
  (city) => !city.launchWeek,
).map((city) => city.slug);

export const FOUNDING_CITY_SLUG_SET: ReadonlySet<string> = new Set(
  FOUNDING_CITY_SLUGS,
);

/** First Monday already on the public tape. */
export const TRACKING_BEGAN_WEEK = "2025-12-22";

/**
 * Monday of the week one year after the first tape print.
 * Dec 22, 2026 is a Tuesday; the print that week is dated Dec 21.
 */
export const ONE_YEAR_RECAP_WEEK = "2026-12-21";

export interface NationalPrint {
  week_of: string;
  bpi_score: number;
}

export interface NationalSeriesCity {
  slug: string;
  history: readonly NationalPrint[] | null | undefined;
}

function weekKey(weekOf: string): string {
  return String(weekOf).slice(0, 10);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Last finite print wins when a city has two rows for one week.
 * Zero is kept so the level matches the previous all-rows average
 * on a tape that stored a zero. NaN is not a print.
 */
function printsByWeek(
  history: readonly NationalPrint[] | null | undefined,
): Map<string, number> {
  const map = new Map<string, number>();
  for (const snap of history ?? []) {
    const week = weekKey(snap.week_of);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) continue;
    if (!Number.isFinite(snap.bpi_score)) continue;
    map.set(week, snap.bpi_score);
  }
  return map;
}

/**
 * Average BPI per week. Same cents rounding as the homepage national level.
 * Pass `slugs` to keep a fixed basket (the Founding 10).
 */
export function averageNationalWeeks(
  cities: readonly NationalSeriesCity[],
  slugs?: ReadonlySet<string>,
): NationalBpiPoint[] {
  const weekMap = new Map<string, { total: number; count: number }>();

  for (const city of cities) {
    if (slugs && !slugs.has(city.slug)) continue;
    for (const [week, bpi] of printsByWeek(city.history)) {
      const entry = weekMap.get(week) ?? { total: 0, count: 0 };
      entry.total += bpi;
      entry.count += 1;
      weekMap.set(week, entry);
    }
  }

  return Array.from(weekMap.entries())
    .map(([week_of, { total, count }]) => ({
      week_of,
      avg_bpi: round2(total / count),
      city_count: count,
    }))
    .sort((a, b) => a.week_of.localeCompare(b.week_of));
}

export function foundingNationalWeeks(
  cities: readonly NationalSeriesCity[],
): NationalBpiPoint[] {
  return averageNationalWeeks(cities, FOUNDING_CITY_SLUG_SET);
}

/**
 * Percent change between the two latest weeks, averaged only across cities
 * that printed in both. Null when nobody did, or the prior average is not
 * positive. Averages are cent-rounded first, matching the national level,
 * so a week where the board did not change size matches the old
 * all-cities formula.
 */
export function likeForLikeNationalChange(
  cities: readonly NationalSeriesCity[],
): number | null {
  const weeks = new Set<string>();
  const byCity = cities.map((city) => {
    const prints = printsByWeek(city.history);
    for (const week of prints.keys()) weeks.add(week);
    return prints;
  });
  const sorted = Array.from(weeks).sort();
  if (sorted.length < 2) return null;
  const current = sorted[sorted.length - 1];
  const previous = sorted[sorted.length - 2];

  let curTotal = 0;
  let prevTotal = 0;
  let count = 0;
  for (const prints of byCity) {
    const cur = prints.get(current);
    const prev = prints.get(previous);
    if (cur == null || prev == null) continue;
    curTotal += cur;
    prevTotal += prev;
    count += 1;
  }
  if (count === 0) return null;
  const curAvg = round2(curTotal / count);
  const prevAvg = round2(prevTotal / count);
  if (!(prevAvg > 0)) return null;
  return ((curAvg - prevAvg) / prevAvg) * 100;
}

/**
 * True once a city outside the Founding 10 has a print. A short week
 * among the original ten (a city missed a Monday) is not the expansion.
 */
export function hasExpansionPrint(
  cities: readonly NationalSeriesCity[],
): boolean {
  return cities.some(
    (city) =>
      !FOUNDING_CITY_SLUG_SET.has(city.slug) &&
      printsByWeek(city.history).size > 0,
  );
}

/**
 * History chart, national all-time range, since tracking began, and the
 * Dec 22 one-year recap read the Founding 10 once the board has expanded.
 * Until a non-founding city prints, the level series is that same basket
 * (missing Mondays included), so the chart stays the line already on the
 * homepage.
 */
export function nationalChartSeries(
  level: readonly NationalBpiPoint[],
  founding: readonly NationalBpiPoint[],
  cities: readonly NationalSeriesCity[],
): readonly NationalBpiPoint[] {
  if (hasExpansionPrint(cities) && founding.length > 0) return founding;
  return level;
}

export interface FoundingLongRun {
  fromWeek: string;
  toWeek: string;
  fromAvg: number;
  toAvg: number;
  changePct: number;
  /** Founding cities that printed in both weeks. */
  cityCount: number;
}

/**
 * Founding 10 change between two weeks. Since tracking began is
 * TRACKING_BEGAN_WEEK → the latest founding print. The Dec 22 one-year
 * recap is TRACKING_BEGAN_WEEK → ONE_YEAR_RECAP_WEEK. A city that missed
 * either week is left out. Null when that basket is empty.
 */
export function foundingLongRunChange(
  cities: readonly NationalSeriesCity[],
  fromWeek: string,
  toWeek: string,
): FoundingLongRun | null {
  const from = weekKey(fromWeek);
  const to = weekKey(toWeek);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return null;
  }
  let fromTotal = 0;
  let toTotal = 0;
  let count = 0;
  for (const city of cities) {
    if (!FOUNDING_CITY_SLUG_SET.has(city.slug)) continue;
    const prints = printsByWeek(city.history);
    const open = prints.get(from);
    const close = prints.get(to);
    if (open == null || close == null) continue;
    fromTotal += open;
    toTotal += close;
    count += 1;
  }
  if (count === 0) return null;
  const fromAvg = round2(fromTotal / count);
  const toAvg = round2(toTotal / count);
  if (!(fromAvg > 0)) return null;
  return {
    fromWeek: from,
    toWeek: to,
    fromAvg,
    toAvg,
    changePct: ((toAvg - fromAvg) / fromAvg) * 100,
    cityCount: count,
  };
}

/** Slugs with a positive print on `week`. */
export function slugsOnWeek(
  cities: readonly NationalSeriesCity[],
  week: string,
): string[] {
  const key = weekKey(week);
  const slugs: string[] = [];
  for (const city of cities) {
    if (printsByWeek(city.history).has(key)) slugs.push(city.slug);
  }
  return slugs;
}

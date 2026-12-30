/**
 * Chain price pages: one tracked menu item (Big Mac, ShackBurger) priced in
 * every city that prints it. Pure functions over the city histories the site
 * already loads. Pages render only the summary built here, never the
 * snapshots.
 *
 * Rules the numbers follow:
 *  - The current week is the newest print that is complete enough: at least
 *    half the board printed and the item priced in at least MIN_CITIES cities.
 *    A Monday print that is only a few cities in does not replace the last
 *    full one.
 *  - The headline LEVEL is the average over cities that priced the item that
 *    week. Every CHANGE (week-over-week, four weeks)
 *    uses only cities priced in both weeks, so a city joining the board never
 *    reads as a price move.
 *  - The trend lists the level per week with the city count beside it, over
 *    the original ten cities only (FOUNDING_CITY_SLUG_SET) so a bigger board
 *    does not bend the line. It starts at COLLECTION_START_WEEK and skips thin
 *    weeks (under TREND_MIN_SHARE of that week's original cities).
 */

import { chainRowInWeek, sourceLabel, type ChainDef } from "./chain-items";
import {
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  buildWebPageJsonLd,
  getSiteBaseUrl,
  type FaqItem,
} from "./json-ld";
import { FOUNDING_CITY_SLUG_SET } from "./national";
import type { RawPrice } from "./types";

/** Fewest cities for a chain page to publish a number. */
export const MIN_CITIES = 3;
/** A trend week needs this share of that week's printed cities. */
export const TREND_MIN_SHARE = 0.6;
/** A week counts as printed when this share of the board printed. */
export const BOARD_MIN_SHARE = 0.5;
/**
 * First week of automated weekly collection (the Cloud SQL + Gemini collect
 * shipped Sep 14, 2026). Earlier prints came from the seed and backfill pass
 * and step up sharply at this week (San Francisco's Big Mac went from $5.99
 * to $6.89 in one print), so the trend and every change start here rather
 * than splice two methods into one line.
 */
export const COLLECTION_START_WEEK = "2026-09-14";
/** Previous-print gap (days) still called week-over-week. */
const MAX_PREV_GAP_DAYS = 14;

export interface ChainCityInput {
  city: { slug: string; name: string; state: string };
  history: readonly {
    week_of: string;
    raw_prices?: readonly RawPrice[] | null;
  }[];
}

export interface ChainCityPrice {
  slug: string;
  name: string;
  state: string;
  price: number;
  /** Menu, Website, DoorDash or Uber Eats. Null when unknown. */
  source: string | null;
  /** This city's price in the previous print, if it priced the item then. */
  prevPrice: number | null;
  /** This city's own change vs the previous print, one decimal. */
  changePct: number | null;
}

export interface ChainChange {
  /** The week compared against. */
  fromWeek: string;
  /** Cities priced in both weeks. */
  cities: number;
  fromAvg: number;
  toAvg: number;
  /** One decimal. */
  pct: number;
}

export interface ChainTrendPoint {
  week: string;
  avg: number;
  cities: number;
}

export interface ChainSummary {
  chain: ChainDef;
  weekOf: string;
  /** Cities that priced the item this week. */
  cityCount: number;
  /** Cities that printed this week (any item). */
  boardCount: number;
  /** Cheapest first, then by name. */
  rows: ChainCityPrice[];
  average: number;
  low: number;
  high: number;
  lowCities: ChainCityPrice[];
  highCities: ChainCityPrice[];
  /** (high - low) / low, one decimal. */
  spreadPct: number;
  wow: ChainChange | null;
  fourWeek: ChainChange | null;
  /**
   * Weekly average over the original ten cities only, so a growing board
   * (Dec 14 adds ten) never bends the line. Each point carries its city count.
   */
  trend: ChainTrendPoint[];
  /** Original-ten cities on the board (the trend's basket). */
  trendBasketSize: number;
}

// Collapse floating-point noise from summing dollar inputs before rounding half cents.
export function round2(n: number): number {
  return Math.round(n * 100 + 1e-9) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function dayNumber(week: string): number {
  const [y, m, d] = week.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

function shiftDays(week: string, days: number): string {
  return new Date((dayNumber(week) + days) * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

interface CityTape {
  slug: string;
  name: string;
  state: string;
  /** week -> chain row */
  priced: Map<string, { price: number; source: string | null }>;
  printed: Set<string>;
}

function buildTapes(
  cities: readonly ChainCityInput[],
  chain: ChainDef,
): CityTape[] {
  return cities.map(({ city, history }) => {
    const priced = new Map<string, { price: number; source: string | null }>();
    const printed = new Set<string>();
    for (const snap of history) {
      const week = String(snap.week_of).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) continue;
      printed.add(week);
      const row = chainRowInWeek(snap.raw_prices, chain);
      if (row) priced.set(week, { price: row.price, source: row.source });
      else priced.delete(week);
    }
    return { slug: city.slug, name: city.name, state: city.state, priced, printed };
  });
}

function likeForLike(
  tapes: readonly CityTape[],
  fromWeek: string,
  toWeek: string,
): ChainChange | null {
  let from = 0;
  let to = 0;
  let n = 0;
  for (const tape of tapes) {
    const a = tape.priced.get(fromWeek);
    const b = tape.priced.get(toWeek);
    if (!a || !b) continue;
    from += a.price;
    to += b.price;
    n += 1;
  }
  if (n < MIN_CITIES) return null;
  const fromAvg = round2(from / n);
  const toAvg = round2(to / n);
  if (fromAvg <= 0) return null;
  return {
    fromWeek,
    cities: n,
    fromAvg,
    toAvg,
    pct: round1(((toAvg - fromAvg) / fromAvg) * 100),
  };
}

/** Summary for one chain item, or null when no week has enough cities. */
export function buildChainSummary(
  chain: ChainDef,
  cities: readonly ChainCityInput[],
): ChainSummary | null {
  const tapes = buildTapes(
    cities.filter((c) => c.history.length > 0),
    chain,
  );
  if (tapes.length === 0) return null;

  const boardSize = tapes.length;
  const printedBy = new Map<string, number>();
  const pricedBy = new Map<string, number>();
  for (const tape of tapes) {
    for (const w of tape.printed) printedBy.set(w, (printedBy.get(w) ?? 0) + 1);
    for (const w of tape.priced.keys()) pricedBy.set(w, (pricedBy.get(w) ?? 0) + 1);
  }
  const weeks = Array.from(printedBy.keys()).sort();

  const eligible = weeks.filter(
    (w) =>
      (pricedBy.get(w) ?? 0) >= MIN_CITIES &&
      (printedBy.get(w) ?? 0) >= Math.ceil(boardSize * BOARD_MIN_SHARE),
  );
  const weekOf = eligible[eligible.length - 1];
  if (!weekOf) return null;

  const prevWeek =
    [...eligible]
      .reverse()
      .find(
        (w) =>
          w < weekOf && dayNumber(weekOf) - dayNumber(w) <= MAX_PREV_GAP_DAYS,
      ) ?? null;

  const rows: ChainCityPrice[] = tapes
    .flatMap((tape) => {
      const now = tape.priced.get(weekOf);
      if (!now) return [];
      const prev = prevWeek ? tape.priced.get(prevWeek) : undefined;
      return [
        {
          slug: tape.slug,
          name: tape.name,
          state: tape.state,
          price: now.price,
          source: sourceLabel(now.source),
          prevPrice: prev ? prev.price : null,
          changePct: prev
            ? round1(((now.price - prev.price) / prev.price) * 100)
            : null,
        },
      ];
    })
    .sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));

  const average = round2(rows.reduce((s, r) => s + r.price, 0) / rows.length);
  const low = rows[0].price;
  const high = rows[rows.length - 1].price;

  const fourWeekBase = shiftDays(weekOf, -28);
  const wow = prevWeek ? likeForLike(tapes, prevWeek, weekOf) : null;
  const fourWeek =
    fourWeekBase !== prevWeek ? likeForLike(tapes, fourWeekBase, weekOf) : null;

  const basket = tapes.filter((t) => FOUNDING_CITY_SLUG_SET.has(t.slug));
  const trend: ChainTrendPoint[] = [];
  for (const w of weeks) {
    if (w > weekOf || w < COLLECTION_START_WEEK) continue;
    const priced = basket.filter((t) => t.priced.has(w));
    const printed = basket.filter((t) => t.printed.has(w)).length;
    if (priced.length < MIN_CITIES) continue;
    const thin = priced.length < TREND_MIN_SHARE * printed;
    if (thin && w !== weekOf) continue;
    const total = priced.reduce((sum, t) => sum + (t.priced.get(w)?.price ?? 0), 0);
    trend.push({ week: w, avg: round2(total / priced.length), cities: priced.length });
  }

  return {
    chain,
    weekOf,
    cityCount: rows.length,
    boardCount: printedBy.get(weekOf) ?? rows.length,
    rows,
    average,
    low,
    high,
    lowCities: rows.filter((r) => r.price === low),
    highCities: rows.filter((r) => r.price === high),
    spreadPct: round1(((high - low) / low) * 100),
    wow,
    fourWeek,
    trend,
    trendBasketSize: basket.length,
  };
}

/** Summaries for every chain that has a publishable week. */
export function buildChainSummaries(
  chains: readonly ChainDef[],
  cities: readonly ChainCityInput[],
): ChainSummary[] {
  return chains.flatMap((chain) => {
    const summary = buildChainSummary(chain, cities);
    return summary ? [summary] : [];
  });
}

// ---------- Copy ----------

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** "2026-12-07" -> "Dec 7, 2026". No timezone math. */
export function formatWeek(week: string): string {
  const [y, m, d] = week.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

export function money(n: number): string {
  return `$${n.toFixed(2)}`;
}

/** "+1.2%", "-0.5%", "flat". */
export function formatChange(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct)) return "n/a";
  if (pct === 0) return "flat";
  return `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

export function cityLabel(row: { name: string; state: string }): string {
  return `${row.name}, ${row.state}`;
}

/** "Austin" / "Austin and Boston" / "Austin, Boston and 2 more". */
export function joinCities(
  rows: readonly { name: string }[],
  max = 2,
): string {
  const names = rows.map((r) => r.name);
  if (names.length <= 1) return names[0] ?? "";
  if (names.length <= max) {
    return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  }
  const rest = names.length - (max - 1);
  return `${names.slice(0, max - 1).join(", ")} and ${rest} more`;
}

/** "Low Austin $5.79 · High San Francisco $6.89". */
export function chainRowLabel(s: ChainSummary): string {
  if (s.low === s.high) return `Every city at ${money(s.low)}`;
  return `Low ${joinCities(s.lowCities)} ${money(s.low)} · High ${joinCities(s.highCities)} ${money(s.high)}`;
}

function priceRange(s: ChainSummary): string {
  return s.low === s.high ? money(s.low) : `${money(s.low)}–${money(s.high)}`;
}

export function chainTitle(s: ChainSummary): string {
  if (s.chain.slug === "big-mac") return `Big Mac Price by City | ${money(s.average)} Average in ${s.cityCount} US Cities`;
  if (s.chain.slug !== "shackburger") return `${s.chain.label} Price by City | ${money(s.average)} Estimated Average`;
  return `${s.chain.label} Price by City (Week of ${formatWeek(s.weekOf)}): ${priceRange(s)} | Burger Price Index`;
}

export function chainDescription(s: ChainSummary): string {
  return `The estimated average ${s.chain.label} price is ${money(s.average)} across ${s.cityCount} US cities (week of ${formatWeek(s.weekOf)}). Cheapest: ${joinCities(s.lowCities)} at ${money(s.low)}. Priciest: ${joinCities(s.highCities)} at ${money(s.high)}. Updated every Monday.`;
}

/** The sentence that sits at the top of the page and answers the query. */
export function chainAnswer(s: ChainSummary): string {
  const spread =
    s.low === s.high
      ? "Every city prints the same price."
      : `That's a ${money(s.high - s.low)} (${s.spreadPct.toFixed(1)}%) gap between the cheapest and priciest city.`;
  return `The estimated average ${s.chain.label} price is ${money(s.average)} across the ${s.cityCount} cities we track (week of ${formatWeek(s.weekOf)}). Cheapest: ${joinCities(s.lowCities)} at ${money(s.low)}. Priciest: ${joinCities(s.highCities)} at ${money(s.high)}. ${spread}`;
}

function changeSentence(
  s: ChainSummary,
  change: ChainChange | null,
  label: string,
): string | null {
  if (!change) return null;
  const verb =
    change.pct === 0
      ? "is unchanged"
      : change.pct > 0
        ? `is up ${change.pct.toFixed(1)}%`
        : `is down ${Math.abs(change.pct).toFixed(1)}%`;
  return `${label}, the ${s.chain.label} ${verb} (${money(change.fromAvg)} to ${money(change.toAvg)} across the ${change.cities} cities priced in both weeks).`;
}

export function chainFaqItems(s: ChainSummary): FaqItem[] {
  const { label, chain: brand } = s.chain;
  const weekText = formatWeek(s.weekOf);
  const items: FaqItem[] = [];

  items.push({
    q: `How much is a ${label} right now?`,
    a: `${chainAnswer(s)} We track the standalone ${brand} ${s.chain.item}. A meal with fries and a drink costs extra.`,
  });

  items.push({
    q: `Where is a ${label} cheapest, and where is it priciest?`,
    a: `For the week of ${weekText}, the ${label} is cheapest in ${joinCities(s.lowCities, 3)} at ${money(s.low)} and priciest in ${joinCities(s.highCities, 3)} at ${money(s.high)}. The national average across ${s.cityCount} cities is ${money(s.average)}.`,
  });

  items.push({
    q: `How much is a ${label} in each city?`,
    a: `Week of ${weekText}: ${s.rows.map((r) => `${r.name} ${money(r.price)}`).join(", ")}.`,
  });

  const changes = [
    changeSentence(s, s.wow, "Versus the previous weekly print"),
    changeSentence(s, s.fourWeek, "Versus four weeks ago"),
  ].filter((x): x is string => x != null);
  items.push({
    q: `How has the ${label} price changed?`,
    a:
      changes.length > 0
        ? `${changes.join(" ")} Changes compare only cities priced in both weeks, so a city joining the board never counts as a price move. The weekly trend starts ${formatWeek(COLLECTION_START_WEEK)}, when automated weekly collection began.`
        : `We need at least ${MIN_CITIES} cities priced in two different weeks to call a change. The trend above shows the weekly average as prints come in.`,
  });

  items.push({
    q: `Why does the ${label} cost different amounts in different cities?`,
    a: "Estimates vary by city. Individual branches, promotions and delivery fees can change the price you pay. Check a local pickup menu for a store quote.",
  });

  items.push({
    q: "Where do these prices come from?",
    a: "Most prices are model estimates. “Menu checked” means the restaurant listed the item at that price on the date shown.",
  });

  return items;
}

// ---------- JSON-LD ----------

/**
 * WebPage with a Dataset as mainEntity, a FAQPage, and a BreadcrumbList.
 * Same split as the home and city pages.
 */
export function buildChainJsonLd(
  s: ChainSummary,
  faqItems: readonly FaqItem[],
): Record<string, unknown>[] {
  const base = getSiteBaseUrl();
  const path = `/prices/${s.chain.slug}`;
  const url = `${base}${path}`;
  const firstWeek = s.trend[0]?.week ?? s.weekOf;

  const webpage = buildWebPageJsonLd({
    name: chainTitle(s),
    description: chainDescription(s),
    path,
    dateModified: s.weekOf,
  });
  webpage.mainEntity = {
    "@type": "Dataset",
    name: `${s.chain.label} price by city`,
    description: `Estimated weekly ${s.chain.chain} ${s.chain.item} price in ${s.cityCount} US cities. Average ${money(s.average)} for the week of ${s.weekOf}.`,
    url,
    license: "https://creativecommons.org/licenses/by/4.0/",
    isAccessibleForFree: true,
    creator: { "@type": "Organization", name: "Burger Price Index", url: base },
    publisher: { "@type": "Organization", name: "Burger Price Index", url: base },
    dateModified: s.weekOf,
    temporalCoverage: `${firstWeek}/${s.weekOf}`,
    variableMeasured: {
      "@type": "PropertyValue",
      name: `${s.chain.label} average price`,
      value: s.average,
      unitText: "USD",
    },
  };

  return [
    webpage,
    buildFaqPageJsonLd(faqItems),
    buildBreadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Chain Prices", path: "/prices" },
      { name: s.chain.label, path },
    ]),
  ];
}

// ---------- Index and llms.txt ----------

export function pricesIndexTitle(summaries: readonly ChainSummary[]): string {
  if (summaries.length > 2) return "Burger Prices by City | McDonald’s, Shake Shack, Five Guys & Wendy’s";
  if (chainPairs(summaries).length) return "Big Mac vs. ShackBurger Prices by City | Burger Price Index";
  const parts = summaries.map((s) => `${s.chain.label} ${money(s.average)}`);
  const list = parts.length > 0 ? `: ${parts.join(", ")}` : "";
  return `Chain Burger Prices by City${list} | Burger Price Index`;
}

export function pricesIndexFaqItems(
  summaries: readonly ChainSummary[],
): FaqItem[] {
  const tracked =
    summaries.length > 0
      ? summaries
          .map(
            (s) =>
              `${s.chain.chain} ${s.chain.item} (${money(s.average)} average across ${s.cityCount} cities, week of ${formatWeek(s.weekOf)})`,
          )
          .join("; ")
      : "none yet";
  return [
    {
      q: "Which chain burger prices does the Burger Price Index track?",
      a: `Each page compares estimates for one burger across available cities. We track ${tracked}. Every page lists the price city by city and updates every Monday.`,
    },
    {
      q: "Which Five Guys and Wendy’s burgers count?",
      a: "We track the regular Five Guys Cheeseburger and Wendy’s Dave’s Single. Each average covers only cities with a matching item that week.",
    },
    {
      q: "How are chain burger prices collected?",
      a: "Most prices are model estimates. “Menu checked” means the restaurant listed the item at that price on the date shown.",
    },
  ];
}

export function buildPricesIndexJsonLd(
  summaries: readonly ChainSummary[],
  faqItems: readonly FaqItem[],
): Record<string, unknown>[] {
  const base = getSiteBaseUrl();
  const weekOf = summaries.map((s) => s.weekOf).sort().at(-1) ?? null;
  const webpage = buildWebPageJsonLd({
    name: pricesIndexTitle(summaries),
    description: pricesIndexDescription(summaries),
    path: "/prices",
    dateModified: weekOf,
  });
  const itemList = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Chain burger prices by city",
    url: `${base}/prices`,
    numberOfItems: summaries.length,
    itemListElement: summaries.map((s, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: `${s.chain.label} price by city`,
      url: `${base}/prices/${s.chain.slug}`,
    })),
  };
  return [
    webpage,
    itemList,
    buildFaqPageJsonLd(faqItems),
    buildBreadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Chain Prices", path: "/prices" },
    ]),
  ];
}

export function pricesIndexDescription(
  summaries: readonly ChainSummary[],
): string {
  if (summaries.length === 0) {
    return "Weekly chain burger prices by city from the Burger Price Index.";
  }
  const parts = summaries.map(
    (s) => `${s.chain.label} ${money(s.average)}`,
  );
  return `Estimated US chain burger prices by city this week: ${parts.join(", ")} (sample averages). Compare prices in your city.`;
}

/** One /llms.txt bullet for a chain page. */
export function formatChainLlmsLine(s: ChainSummary, baseUrl: string): string {
  const wow = s.wow ? ` (${formatChange(s.wow.pct)} on the same cities vs the previous print)` : "";
  return `- [${s.chain.label} price by city](${baseUrl}/prices/${s.chain.slug}): average ${money(s.average)} across ${s.cityCount} cities for the week of ${s.weekOf}${wow} (estimated); cheapest ${joinCities(s.lowCities)} ${money(s.low)}, priciest ${joinCities(s.highCities)} ${money(s.high)}`;
}

/** Inner join only. Store differences in cents to preserve ties. */
export function chainPairs(summaries: readonly ChainSummary[]) {
  const mac = summaries.find(s => s.chain.slug === "big-mac");
  const shack = summaries.find(s => s.chain.slug === "shackburger");
  if (!mac || !shack || mac.weekOf !== shack.weekOf) return [];
  const other = new Map(shack.rows.map(r => [r.slug, r.price]));
  return mac.rows.flatMap(row => {
    const price = other.get(row.slug);
    if (price == null) return [];
    const gap = Math.round(price * 100) - Math.round(row.price * 100);
    return [{slug: row.slug, name: row.name, mac: row.price, shack: price, gap}];
  }).sort((a,b) => b.gap - a.gap || a.name.localeCompare(b.name));
}

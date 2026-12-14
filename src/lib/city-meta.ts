/**
 * City page search title, description, and the plain-language cost answer.
 * Dollars are that city's latest print: the BPI, its week-over-week change,
 * and the cheapest restaurant on the same print (the Value Trade the page
 * already shows). Rank is among cities with a print, highest BPI first.
 * No positive print, or no cheapest price, drops those dollars instead of
 * inventing them. A cheapest price with no restaurant name still fills the
 * title; the sentence and snippet omit the "at <restaurant>" clause.
 */

/** Google usually cuts titles near this length. */
export const CITY_META_TITLE_MAX = 65;

/** Search snippets cut around 160 characters. */
export const CITY_META_DESCRIPTION_MAX = 160;

const TITLE_SUFFIX = " | Burger Price Index";

/**
 * Bare city names read fine except where the bare name is also a state.
 * The roster stores DC as "Washington". Same exception as home-meta.ts.
 */
const DISPLAY_NAME_BY_SLUG: Record<string, string> = {
  "washington-dc": "Washington, D.C.",
};

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export interface CityMetaInput {
  name: string;
  slug?: string | null;
  /** Latest city BPI. Null, non-finite, or <= 0 is "no print". */
  bpi: number | null;
  /** Like-for-like week-over-week percent. Null when there is no prior print. */
  changePct: number | null;
  /** Monday of that print, YYYY-MM-DD. */
  weekOf: string | null;
  /** Cheapest burger on that print. */
  cheapestPrice: number | null;
  cheapestRestaurant: string | null;
  /**
   * 1-based rank among printed cities, highest BPI first.
   * Null, non-finite, or < 1 hides the rank.
   */
  rank: number | null;
  /** Cities in that ranking. The rank line is hidden when this is missing. */
  printedCities: number | null;
}

export interface CityCostSentence {
  /** Display city name, e.g. "New York" or "Washington, D.C." */
  city: string;
  /** Full sentence, including the rank words when a rank exists. */
  text: string;
  /** Text before the rankings link. Includes a trailing space when rankLabel is set. */
  beforeRank: string;
  /** "ranked #3 of 20 cities", or null when rank is unknown. */
  rankLabel: string | null;
  /** "." when the rank is linked, otherwise "". */
  afterRank: string;
}

export interface CityCostFaq {
  q: string;
  a: string;
}

export function cityDisplayName(name: string, slug?: string | null): string {
  const override = slug ? DISPLAY_NAME_BY_SLUG[slug] : undefined;
  const display = (override || name).trim();
  return display || name.trim();
}

function weekParts(
  weekOf: string | null | undefined,
): { year: number; month: string; day: number } | null {
  const day = String(weekOf ?? "").slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const month = Number(match[2]);
  const date = Number(match[3]);
  if (month < 1 || month > 12 || date < 1 || date > 31) return null;
  return { year: Number(match[1]), month: MONTHS[month - 1], day: date };
}

/** "Dec 14, 2026". Parsed from the date string so the label doesn't shift by timezone. */
function weekMonDYear(weekOf: string | null | undefined): string | null {
  const parts = weekParts(weekOf);
  if (!parts) return null;
  return `${parts.month} ${parts.day}, ${parts.year}`;
}

/** Finite and strictly positive. $0.00 and $NaN are not a price. */
function usablePrice(n: number | null | undefined): number | null {
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return null;
  return n;
}

function money(n: number): string {
  return `$${n.toFixed(2)}`;
}

function cleanRestaurant(name: string | null | undefined): string | null {
  const cleaned = name?.replace(/\s+/g, " ").trim() ?? "";
  return cleaned || null;
}

function cheapestOffer(
  input: CityMetaInput,
): { price: string; restaurant: string } | null {
  const price = usablePrice(input.cheapestPrice);
  const restaurant = cleanRestaurant(input.cheapestRestaurant);
  if (price == null || !restaurant) return null;
  return { price: money(price), restaurant };
}

/** "down 15.5% from last week" / "up 3.5% from last week" / "unchanged from last week". */
function wowPhrase(changePct: number | null | undefined): string | null {
  if (typeof changePct !== "number" || !Number.isFinite(changePct)) return null;
  const abs = Math.abs(changePct).toFixed(1);
  if (abs === "0.0") return "unchanged from last week";
  return changePct < 0
    ? `down ${abs}% from last week`
    : `up ${abs}% from last week`;
}

function wholeCount(n: number | null | undefined): number | null {
  if (typeof n !== "number" || !Number.isFinite(n) || n < 1) return null;
  return Math.round(n);
}

function rankFacts(
  input: CityMetaInput,
): { rank: number; total: number } | null {
  const rank = wholeCount(input.rank);
  const total = wholeCount(input.printedCities);
  if (rank == null || total == null || rank > total) return null;
  return { rank, total };
}

function citiesWord(total: number): string {
  return total === 1 ? "city" : "cities";
}

/** "ranked #3 of 20 cities" */
function rankPhrase(facts: { rank: number; total: number }): string {
  return `ranked #${facts.rank} of ${facts.total} ${citiesWord(facts.total)}`;
}

function rankSentence(facts: { rank: number; total: number }): string {
  const phrase = rankPhrase(facts);
  return `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}.`;
}

function costLead(
  city: string,
  price: string,
  week: string | null,
  wow: string | null,
): string {
  const weekBit = week ? ` (week of ${week})` : "";
  const wowBit = wow ? `, ${wow}` : "";
  return `The average burger in ${city} costs ${price} this week${weekBit}${wowBit}.`;
}

/** Suffix stays only when the whole title still fits. */
function withOptionalSuffix(core: string, maxChars: number): string | null {
  const withSuffix = `${core}${TITLE_SUFFIX}`;
  if (withSuffix.length <= maxChars) return withSuffix;
  if (core.length <= maxChars) return core;
  return null;
}

/**
 * "Burger Prices in <City>: Avg $X, Cheapest $Y | Burger Price Index".
 * The brand suffix drops first when the line would pass `maxChars`.
 * No print, or no cheapest price on that print → the short fallback.
 */
export function buildCityMetaTitle(
  input: CityMetaInput,
  maxChars: number = CITY_META_TITLE_MAX,
): string {
  const city = cityDisplayName(input.name, input.slug);
  const fallbackCore = `Burger Prices in ${city}`;
  const price = usablePrice(input.bpi);
  const cheapest = usablePrice(input.cheapestPrice);

  if (price != null && cheapest != null) {
    const pricedCore = `Burger Prices in ${city}: Avg ${money(price)}, Cheapest ${money(cheapest)}`;
    const priced = withOptionalSuffix(pricedCore, maxChars);
    if (priced) return priced;
    const avgCore = `Burger Prices in ${city}: Avg ${money(price)}`;
    const avgOnly = withOptionalSuffix(avgCore, maxChars);
    if (avgOnly) return avgOnly;
    return avgCore;
  }

  return withOptionalSuffix(fallbackCore, maxChars) ?? fallbackCore;
}

interface DescriptionParts {
  city: string;
  price: string;
  week: string | null;
  wow: string | null;
  cheapest: string | null;
  /** "Ranked #2 of 20 cities." */
  rank: string | null;
  /** "Ranked #2 of 20." Used only when the full rank line does not fit. */
  rankShort: string | null;
}

function descriptionParts(input: CityMetaInput): DescriptionParts | null {
  const price = usablePrice(input.bpi);
  if (price == null) return null;
  const offer = cheapestOffer(input);
  const facts = rankFacts(input);
  return {
    city: cityDisplayName(input.name, input.slug),
    price: money(price),
    week: weekMonDYear(input.weekOf),
    wow: wowPhrase(input.changePct),
    cheapest: offer ? `Cheapest: ${offer.price} at ${offer.restaurant}.` : null,
    rank: facts ? rankSentence(facts) : null,
    rankShort: facts ? `Ranked #${facts.rank} of ${facts.total}.` : null,
  };
}

/**
 * Most complete tail first. The rank line loses the word "cities" before
 * the whole rank is dropped, so a two-character overflow keeps the place.
 */
function tailSequences(parts: DescriptionParts): string[][] {
  const ranks = [parts.rank, parts.rankShort].filter(
    (line, index, all): line is string => line != null && all.indexOf(line) === index,
  );
  const sequences: string[][] = [];
  if (parts.cheapest) {
    for (const rank of ranks) sequences.push([parts.cheapest, rank]);
    sequences.push([parts.cheapest]);
  } else {
    for (const rank of ranks) sequences.push([rank]);
  }
  sequences.push([]);
  return sequences;
}

function composeDescription(parts: DescriptionParts, withWeek: boolean, withWow: boolean): string {
  const lead = costLead(
    parts.city,
    parts.price,
    withWeek ? parts.week : null,
    withWow ? parts.wow : null,
  );
  return [lead, parts.cheapest, parts.rank].filter(Boolean).join(" ");
}

/**
 * Snippet under the title. The dollar answer stays. Once the line passes
 * CITY_META_DESCRIPTION_MAX, the rank line drops the word "cities", then
 * the rank, then the restaurant, then the week and the move.
 */
export function buildCityMetaDescription(
  input: CityMetaInput,
  maxChars: number = CITY_META_DESCRIPTION_MAX,
): string {
  const city = cityDisplayName(input.name, input.slug);
  const parts = descriptionParts(input);
  if (!parts) {
    const fallback = `Burger prices in ${city}, tracked weekly by the Burger Price Index.`;
    if (fallback.length <= maxChars) return fallback;
    const short = `Burger prices in ${city}.`;
    return short.length <= maxChars ? short : fallback;
  }

  const leads: Array<{ week: boolean; wow: boolean }> = [
    { week: true, wow: true },
    { week: false, wow: true },
    { week: true, wow: false },
    { week: false, wow: false },
  ];
  const tails = tailSequences(parts);

  for (const lead of leads) {
    const head = costLead(
      parts.city,
      parts.price,
      lead.week ? parts.week : null,
      lead.wow ? parts.wow : null,
    );
    for (const extra of tails) {
      const line = [head, ...extra].join(" ");
      if (line.length <= maxChars) return line;
    }
  }

  const bare = `The average burger in ${parts.city} costs ${parts.price}.`;
  return bare.length <= maxChars ? bare : bare;
}

/**
 * One sentence for the city page answer box.
 * Null when this city has no positive print.
 */
export function buildCityCostSentence(
  input: CityMetaInput,
): CityCostSentence | null {
  const parts = descriptionParts(input);
  if (!parts) return null;

  let body = `The average burger in ${parts.city} costs ${parts.price} this week`;
  if (parts.week) body += ` (week of ${parts.week})`;
  if (parts.wow) body += `, ${parts.wow}`;
  if (parts.cheapest) {
    const offer = cheapestOffer(input);
    if (offer) body += `, with the cheapest ${offer.price} at ${offer.restaurant}`;
  }

  const facts = rankFacts(input);
  if (facts) {
    const rankLabel = rankPhrase(facts);
    return {
      city: parts.city,
      text: `${body}, ${rankLabel}.`,
      beforeRank: `${body}, `,
      rankLabel,
      afterRank: ".",
    };
  }

  const text = `${body}.`;
  return {
    city: parts.city,
    text,
    beforeRank: text,
    rankLabel: null,
    afterRank: "",
  };
}

/**
 * "How much does a burger cost in <City>?" for the accordion and FAQPage
 * JSON-LD. The answer is the full snippet, not the length-trimmed one.
 * Null when there is no positive print, so a city still collecting data
 * does not grow a second empty FAQ.
 */
export function buildCityBurgerCostFaq(input: CityMetaInput): CityCostFaq | null {
  const parts = descriptionParts(input);
  if (!parts) return null;
  return {
    q: `How much does a burger cost in ${parts.city}?`,
    a: composeDescription(parts, true, true),
  };
}

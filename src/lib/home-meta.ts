/**
 * Homepage search title and description.
 * Dollars come from the latest getNationalBpiHistory point (the national
 * card). WoW is likeForLikeNationalChange. City count is that week's print
 * count. Cheapest and priciest are cities that printed the same week.
 * No finite positive print → the layout's generic title and description.
 */

import { shortCityName } from "./newsletter-headline";

/** Google usually cuts titles near this length. */
export const HOME_META_TITLE_MAX = 65;

/** Search snippets cut around 160 characters. */
export const HOME_META_DESCRIPTION_MAX = 160;

/** Layout metadata title — keep in sync with src/app/layout.tsx */
export const GENERIC_HOME_TITLE =
  "Burger Price Index | The Financial Index for Burger Lovers";

/** Layout metadata description — keep in sync with src/app/layout.tsx */
export const GENERIC_HOME_DESCRIPTION =
  "Track burger prices across US cities with the BPI. Weekly national index, city showdowns, market reports, and the Burger of the Week.";

const HOME_AVERAGE_FAQ_QUESTION =
  "What is the average price of a burger in the US?";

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

export interface HomeMetaInput {
  /** Latest national BPI. Null, non-finite, or <= 0 is "no data". */
  avgBpi: number | null;
  /** Monday of that print, YYYY-MM-DD. */
  weekOf: string | null;
  /** Like-for-like week-over-week percent. Null when there is no prior print. */
  changePct: number | null;
  /** Cities included in that week's national average. */
  cityCount: number;
  /** Lowest-BPI city that printed that week. State codes are stripped. */
  cheapestCity: string | null;
  /** Highest-BPI city that printed that week. State codes are stripped. */
  priciestCity: string | null;
}

export interface HomeMetaHistoryPoint {
  week_of: string;
  avg_bpi: number;
  city_count: number;
}

export interface HomeMetaCityPrint {
  name: string;
  slug?: string;
  bpi: number | null;
  weekOf: string | null;
}

export interface HomeFaqItem {
  q: string;
  a: string;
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

/** "Dec 7" — no year, so the title can try to keep the week. */
function weekMonD(weekOf: string | null | undefined): string | null {
  const parts = weekParts(weekOf);
  if (!parts) return null;
  return `${parts.month} ${parts.day}`;
}

/** "Dec 7, 2026" for the FAQ answer. */
function weekMonDYear(weekOf: string | null | undefined): string | null {
  const parts = weekParts(weekOf);
  if (!parts) return null;
  return `${parts.month} ${parts.day}, ${parts.year}`;
}

/** Finite and strictly positive. $0.00 and $NaN are not a print. */
function usablePrice(n: number | null | undefined): number | null {
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return null;
  return n;
}

function money(n: number): string {
  return `$${n.toFixed(2)}`;
}

/** "+3.5%" / "-1.2%" / "+0.0%". Null when the change is not a real number. */
function signedPct(changePct: number | null | undefined): string | null {
  if (typeof changePct !== "number" || !Number.isFinite(changePct)) return null;
  const sign = changePct >= 0 ? "+" : "";
  return `${sign}${changePct.toFixed(1)}%`;
}

function printedCount(n: number | null | undefined): number | null {
  if (typeof n !== "number" || !Number.isFinite(n) || n < 1) return null;
  return Math.round(n);
}

function citiesWord(count: number): string {
  return count === 1 ? "city" : "cities";
}

function metaCity(name: string | null | undefined): string | null {
  if (!name || !name.trim()) return null;
  const short = shortCityName(name);
  return short || null;
}

/**
 * Bare city names read fine except where the bare name is also a state:
 * the roster stores DC as "Washington", which would read as Washington
 * state. shortCityName leaves "Washington, D.C." intact.
 */
const DISPLAY_NAME_BY_SLUG: Record<string, string> = {
  "washington-dc": "Washington, D.C.",
};

function displayCityName(city: HomeMetaCityPrint): string {
  return (city.slug && DISPLAY_NAME_BY_SLUG[city.slug]) || city.name;
}

function weekKey(weekOf: string | null | undefined): string | null {
  const day = String(weekOf ?? "").slice(0, 10);
  return weekParts(day) ? day : null;
}

/**
 * Latest national print plus the cities on that same week.
 * `history` is getNationalBpiHistory (oldest week first is fine; we sort).
 * `changePct` is likeForLikeNationalChange. Names stay as stored; the
 * title and description strip state codes.
 */
export function homeMetaInputFromNational(opts: {
  history: readonly HomeMetaHistoryPoint[];
  changePct: number | null;
  cities: readonly HomeMetaCityPrint[];
}): HomeMetaInput {
  const points = opts.history
    .filter(
      (point) =>
        typeof point.avg_bpi === "number" &&
        Number.isFinite(point.avg_bpi) &&
        weekKey(point.week_of) != null,
    )
    .sort((a, b) => weekKey(a.week_of)!.localeCompare(weekKey(b.week_of)!));
  const current = points.length > 0 ? points[points.length - 1] : null;
  const week = current ? weekKey(current.week_of) : null;

  const printed = opts.cities
    .filter(
      (city): city is HomeMetaCityPrint & { bpi: number } =>
        week != null &&
        weekKey(city.weekOf) === week &&
        typeof city.bpi === "number" &&
        Number.isFinite(city.bpi) &&
        city.bpi > 0,
    )
    .sort(
      (a, b) =>
        a.bpi - b.bpi ||
        a.name.localeCompare(b.name) ||
        (a.slug ?? "").localeCompare(b.slug ?? ""),
    );

  const countFromPrint =
    current &&
    typeof current.city_count === "number" &&
    Number.isFinite(current.city_count) &&
    current.city_count >= 1
      ? current.city_count
      : printed.length;

  const cheapest = printed[0];
  const priciest = printed.length > 0 ? printed[printed.length - 1] : undefined;

  return {
    avgBpi: current?.avg_bpi ?? null,
    weekOf: week,
    changePct:
      typeof opts.changePct === "number" && Number.isFinite(opts.changePct)
        ? opts.changePct
        : null,
    cityCount: countFromPrint,
    cheapestCity: cheapest ? displayCityName(cheapest) : null,
    priciestCity: priciest ? displayCityName(priciest) : null,
  };
}

/**
 * Absolute homepage title. Includes "(Week of Mon D)" when that still fits
 * `maxChars` (default HOME_META_TITLE_MAX); otherwise drops the week and
 * keeps the dollars.
 */
export function buildHomeMetaTitle(
  input: HomeMetaInput,
  maxChars: number = HOME_META_TITLE_MAX,
): string {
  const price = usablePrice(input.avgBpi);
  if (price == null) return GENERIC_HOME_TITLE;

  const dollars = money(price);
  const short = `Average Burger Price in the US: ${dollars} | Burger Price Index`;
  const week = weekMonD(input.weekOf);
  if (!week) return short;

  const withWeek = `Average Burger Price in the US: ${dollars} (Week of ${week}) | Burger Price Index`;
  return withWeek.length <= maxChars ? withWeek : short;
}

/**
 * Snippet under the title. Clauses drop from the end until the line fits
 * HOME_META_DESCRIPTION_MAX. The dollar amount stays.
 */
export function buildHomeMetaDescription(input: HomeMetaInput): string {
  const price = usablePrice(input.avgBpi);
  if (price == null) return GENERIC_HOME_DESCRIPTION;

  const wow = signedPct(input.changePct);
  const count = printedCount(input.cityCount);
  const lead = `The average US burger costs ${money(price)} this week${
    wow ? ` (${wow})` : ""
  }`;
  const across =
    count != null ? `, across ${count} ${citiesWord(count)}` : "";
  const base = `${lead}${across}.`;

  const cheap = metaCity(input.cheapestCity);
  const pricey = metaCity(input.priciestCity);
  const cities: string[] = [];
  if (cheap && pricey && cheap === pricey) {
    cities.push(`Cheapest and priciest: ${cheap}.`);
  } else {
    if (cheap) cities.push(`Cheapest: ${cheap}.`);
    if (pricey) cities.push(`Priciest: ${pricey}.`);
  }
  const monday = "Updated every Monday.";

  // City names go first when the line is long. The Monday closer stays.
  const kept = [...cities];
  while (true) {
    const line = [base, ...kept, monday].join(" ");
    if (line.length <= HOME_META_DESCRIPTION_MAX) return line;
    if (kept.length === 0) break;
    kept.pop();
  }
  if (base.length <= HOME_META_DESCRIPTION_MAX) return base;
  return `${lead}.`;
}

/**
 * Homepage FAQ for the accordion and FAQPage JSON-LD.
 * Null when there is no positive national print.
 */
export function buildHomeAveragePriceFaq(
  input: HomeMetaInput,
): HomeFaqItem | null {
  const price = usablePrice(input.avgBpi);
  if (price == null) return null;

  const week = weekMonDYear(input.weekOf);
  const wow = signedPct(input.changePct);
  const count = printedCount(input.cityCount);
  const when = week ? ` for the week of ${week}` : " this week";
  const wowBit = wow ? ` (${wow} WoW)` : "";
  const across =
    count != null ? `, across ${count} ${citiesWord(count)}` : "";

  const cheap = metaCity(input.cheapestCity);
  const pricey = metaCity(input.priciestCity);
  let extremes = "";
  if (cheap && pricey && cheap === pricey) {
    extremes = ` ${cheap} holds both ends of the tape.`;
  } else if (cheap && pricey) {
    extremes = ` ${cheap} is the value trade; ${pricey} prints the premium.`;
  } else if (cheap) {
    extremes = ` ${cheap} is the value trade.`;
  } else if (pricey) {
    extremes = ` ${pricey} prints the premium.`;
  }

  return {
    q: HOME_AVERAGE_FAQ_QUESTION,
    a: `The average US burger costs ${money(price)}${when}${wowBit}${across}.${extremes} Updated every Monday.`,
  };
}

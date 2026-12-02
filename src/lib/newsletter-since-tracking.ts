import {
  formatInceptionPercent,
  formatTapeWeekWithYear,
  selectTrackedPrints,
} from "./city-readout";
import { TRACKING_BEGAN_WEEK } from "./national";
import {
  buildSinceTrackingBoard,
  SINCE_TRACKING_HREF,
  type SinceTrackingBoardRow,
  type SinceTrackingCity,
} from "./since-tracking-board";

/** Newsletter link to the rankings Since Tracking Began board. */
export const NEWSLETTER_SINCE_TRACKING_HREF = `/rankings${SINCE_TRACKING_HREF}`;

/** One city on a since-tracking extreme (best or worst percent). */
export interface SinceTrackingBriefCity {
  slug: string;
  name: string;
  state: string | null;
  /** Percent change from that city's own first print, one decimal. */
  changePct: number;
}

/**
 * Best and worst percent change since each city's own first print.
 * `worst` is null when every ranked city shares one percent, so the line
 * does not name the same cities twice.
 */
export interface SinceTrackingBrief {
  weekOf: string;
  /** Monday tracking began. The parenthetical on the line. */
  beganWeek: string;
  best: SinceTrackingBriefCity[];
  worst: SinceTrackingBriefCity[] | null;
}

/**
 * City history the newsletter reads. Matches CityDashboardData.
 * A later row on the same week is the print that counts.
 */
export interface SinceTrackingWeekCity {
  city: { slug: string; name: string; state?: string | null };
  history?: SinceTrackingCity["history"];
}

export type SinceTrackingToken =
  | { type: "text"; text: string }
  | { type: "city"; slug: string; name: string };

/**
 * Since tracking began for one edition week.
 * Uses buildSinceTrackingBoard through that week only. A later print never
 * leaks into an archived issue. Null when that week is the first print,
 * and when no city has eight tracked prints by then — the same bar as the
 * rankings board, which hides the line.
 */
export function buildSinceTrackingBriefForWeek(
  cities: readonly SinceTrackingWeekCity[],
  weekOf: string,
): SinceTrackingBrief | null {
  const week = weekKey(weekOf);
  if (!week) return null;
  const earliest = earliestTrackedWeek(cities, week);
  if (earliest == null || earliest === week) return null;

  const boardCities: SinceTrackingCity[] = [];
  for (const entry of cities) {
    const city = entry.city;
    if (!city?.slug) continue;
    boardCities.push({
      slug: city.slug,
      name: city.name,
      state: city.state ?? null,
      history: entry.history ?? null,
    });
  }

  const rows = buildSinceTrackingBoard(boardCities, week);
  if (!rows) return null;

  const best = extremes(rows, "max");
  const worst = extremes(rows, "min");
  const samePct = tenths(best[0].changePct) === tenths(worst[0].changePct);
  return {
    weekOf: week,
    beganWeek: TRACKING_BEGAN_WEEK,
    best: best.map(toRef),
    worst: samePct ? null : worst.map(toRef),
  };
}

/** One newsletter line. City tokens stay separate so the page can link them. */
export function sinceTrackingBriefTokens(
  brief: SinceTrackingBrief,
): SinceTrackingToken[] {
  if (brief.best.length === 0) return [];
  const tokens: SinceTrackingToken[] = [];
  pushText(
    tokens,
    `Since tracking began (${formatTapeWeekWithYear(brief.beganWeek)}): `,
  );
  if (brief.worst && brief.worst.length > 0) {
    pushText(tokens, "best ");
    appendPole(tokens, brief.best);
    pushText(tokens, ", worst ");
    appendPole(tokens, brief.worst);
  } else {
    appendPole(tokens, brief.best);
  }
  pushText(tokens, ".");
  return tokens;
}

/** Plain text of sinceTrackingBriefTokens, for tests. */
export function formatSinceTrackingBrief(brief: SinceTrackingBrief): string {
  return sinceTrackingBriefTokens(brief)
    .map((token) => (token.type === "text" ? token.text : token.name))
    .join("");
}

/**
 * Earliest tracked print on or before `week`, first slug only.
 * Null when nobody has printed by then. Equal to `week` means the issue
 * is the open: there is no earlier price to compare.
 */
function earliestTrackedWeek(
  cities: readonly SinceTrackingWeekCity[],
  week: string,
): string | null {
  const seen = new Set<string>();
  let earliest: string | null = null;
  for (const entry of cities) {
    const slug = entry.city?.slug;
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    const prints = selectTrackedPrints(entry.history, week);
    if (prints.length === 0) continue;
    const first = String(prints[0].week_of).slice(0, 10);
    if (!earliest || first < earliest) earliest = first;
  }
  return earliest;
}

function extremes(
  rows: readonly SinceTrackingBoardRow[],
  which: "max" | "min",
): SinceTrackingBoardRow[] {
  const values = rows.map((row) => tenths(row.changePct));
  const target = which === "max" ? Math.max(...values) : Math.min(...values);
  return rows.filter((row) => tenths(row.changePct) === target);
}

function toRef(row: SinceTrackingBoardRow): SinceTrackingBriefCity {
  return {
    slug: row.slug,
    name: row.name,
    state: row.state,
    changePct: row.changePct,
  };
}

/** One city names the percent. A tie says "tied at" so two cities do not read like one price. */
function appendPole(
  tokens: SinceTrackingToken[],
  cities: readonly SinceTrackingBriefCity[],
): void {
  appendCities(tokens, cities);
  const pct = formatInceptionPercent(cities[0].changePct);
  pushText(tokens, cities.length > 1 ? `, tied at ${pct}` : ` ${pct}`);
}

function appendCities(
  tokens: SinceTrackingToken[],
  cities: readonly SinceTrackingBriefCity[],
): void {
  cities.forEach((city, i) => {
    const sep = citySeparator(i, cities.length);
    if (sep) pushText(tokens, sep);
    tokens.push({ type: "city", slug: city.slug, name: city.name });
  });
}

function citySeparator(index: number, total: number): string {
  if (index === 0) return "";
  if (index === total - 1) return total === 2 ? " and " : ", and ";
  return ", ";
}

function pushText(tokens: SinceTrackingToken[], text: string): void {
  const prev = tokens[tokens.length - 1];
  if (prev && prev.type === "text") prev.text += text;
  else tokens.push({ type: "text", text });
}

function tenths(changePct: number): number {
  return Math.round(changePct * 10);
}

function weekKey(week: string | null | undefined): string | null {
  if (!week) return null;
  const key = week.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
}

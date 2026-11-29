import type { StreakDirection } from "./city-readout";
import {
  buildMomentumBoard,
  formatMomentumGap,
  MOMENTUM_BOARD_HREF,
  type MomentumBoardRow,
  type MomentumCity,
} from "./momentum-board";

/** Newsletter link to the rankings Momentum Board. */
export const NEWSLETTER_MOMENTUM_HREF = `/rankings${MOMENTUM_BOARD_HREF}`;

/** One city on a momentum extreme (hottest or coldest gap). */
export interface MomentumBriefCity {
  slug: string;
  name: string;
  state: string | null;
  /** Latest print minus the rounded 4-week average. */
  gap: number;
  /** Same sentence the city page prints. Null below two tracked prints. */
  streak: string | null;
  streakDirection: StreakDirection | null;
  streakLength: number | null;
}

/**
 * Hottest and coldest gap versus the 4-week average for one print.
 * `coldest` is null when every ranked city shares one gap, so the line
 * does not repeat the same cities as both extremes.
 */
export interface MomentumBrief {
  weekOf: string;
  hottest: MomentumBriefCity[];
  coldest: MomentumBriefCity[] | null;
}

/**
 * City history the newsletter reads. Matches CityDashboardData.
 * A later row on the same week is the print that counts.
 */
export interface MomentumWeekCity {
  city: { slug: string; name: string; state?: string | null };
  history?: MomentumCity["history"];
}

export type MomentumToken =
  | { type: "text"; text: string }
  | { type: "city"; slug: string; name: string };

/**
 * Momentum for one edition week.
 * Uses buildMomentumBoard through that week only. A later print never
 * leaks into an archived issue. Null when no city has four tracked prints
 * by then — the same bar as the 4-week average — which hides the line.
 */
export function buildMomentumBriefForWeek(
  cities: readonly MomentumWeekCity[],
  weekOf: string,
): MomentumBrief | null {
  const week = weekKey(weekOf);
  if (!week) return null;

  const boardCities: MomentumCity[] = [];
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

  const rows = buildMomentumBoard(boardCities, week);
  if (!rows) return null;
  const gapped = rows.filter(hasGap);
  if (gapped.length === 0) return null;

  const hottest = extremes(gapped, "max");
  const coldest = extremes(gapped, "min");
  const sameGap = gapCents(hottest[0].gap) === gapCents(coldest[0].gap);
  return {
    weekOf: week,
    hottest: hottest.map(toRef),
    coldest: sameGap ? null : coldest.map(toRef),
  };
}

/** One newsletter line. City tokens stay separate so the page can link them. */
export function momentumBriefTokens(brief: MomentumBrief): MomentumToken[] {
  if (brief.hottest.length === 0) return [];
  const tokens: MomentumToken[] = [];
  pushText(tokens, "Momentum: ");
  if (brief.coldest && brief.coldest.length > 0) {
    pushText(tokens, "hottest ");
    appendCities(tokens, brief.hottest);
    pushText(tokens, versusClause(brief.hottest, true));
    appendStreak(tokens, brief.hottest, "full");
    pushText(tokens, "; coldest ");
    appendCities(tokens, brief.coldest);
    pushText(tokens, versusClause(brief.coldest, false));
    appendStreak(tokens, brief.coldest, "short");
  } else {
    appendCities(tokens, brief.hottest);
    pushText(tokens, versusClause(brief.hottest, true));
    appendStreak(tokens, brief.hottest, "full");
  }
  pushText(tokens, ".");
  return tokens;
}

/** Plain text of momentumBriefTokens, for tests. */
export function formatMomentumBrief(brief: MomentumBrief): string {
  return momentumBriefTokens(brief)
    .map((token) => (token.type === "text" ? token.text : token.name))
    .join("");
}

function hasGap(row: MomentumBoardRow): row is MomentumBoardRow & { gap: number } {
  return row.gap != null;
}

function extremes(
  rows: readonly (MomentumBoardRow & { gap: number })[],
  which: "max" | "min",
): (MomentumBoardRow & { gap: number })[] {
  const cents = rows.map((row) => gapCents(row.gap));
  const target = which === "max" ? Math.max(...cents) : Math.min(...cents);
  return rows.filter((row) => gapCents(row.gap) === target);
}

function toRef(row: MomentumBoardRow & { gap: number }): MomentumBriefCity {
  return {
    slug: row.slug,
    name: row.name,
    state: row.state,
    gap: row.gap,
    streak: row.streak,
    streakDirection: row.streakDirection,
    streakLength: row.streakLength,
  };
}

/**
 * Hottest names the average. Coldest does not repeat it.
 * A tie says "tied at" so two cities do not read like one price.
 */
function versusClause(
  cities: readonly MomentumBriefCity[],
  withAverage: boolean,
): string {
  const gap = formatMomentumGap(cities[0].gap);
  const tied = cities.length > 1;
  const amount = tied ? `tied at ${gap}` : gap;
  if (!withAverage) return `, ${amount}`;
  const vs = tied ? "vs the 4-week average" : "vs its 4-week average";
  return `, ${amount} ${vs}`;
}

function appendStreak(
  tokens: MomentumToken[],
  cities: readonly MomentumBriefCity[],
  style: "full" | "short",
): void {
  const phrase = sharedStreak(cities, style);
  if (phrase) pushText(tokens, ` (${phrase})`);
}

/**
 * Parenthetical only when every city on the extreme shares one streak.
 * Full is the city-page sentence, lowercased. Short is the coldest clause:
 * "down 2", "up 1", "flat".
 */
function sharedStreak(
  cities: readonly MomentumBriefCity[],
  style: "full" | "short",
): string | null {
  const phrases = cities.map((city) =>
    style === "full" ? fullStreak(city) : shortStreak(city),
  );
  const first = phrases[0];
  if (!first || phrases.some((phrase) => phrase !== first)) return null;
  return first;
}

function fullStreak(city: MomentumBriefCity): string | null {
  if (!city.streak) return null;
  return city.streak.charAt(0).toLowerCase() + city.streak.slice(1);
}

function shortStreak(city: MomentumBriefCity): string | null {
  if (city.streakDirection === "flat") return "flat";
  if (
    (city.streakDirection === "up" || city.streakDirection === "down") &&
    city.streakLength != null
  ) {
    return `${city.streakDirection} ${city.streakLength}`;
  }
  return null;
}

function appendCities(tokens: MomentumToken[], cities: readonly MomentumBriefCity[]): void {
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

function pushText(tokens: MomentumToken[], text: string): void {
  const prev = tokens[tokens.length - 1];
  if (prev && prev.type === "text") prev.text += text;
  else tokens.push({ type: "text", text });
}

function gapCents(delta: number): number {
  return Math.round(delta * 100);
}

function weekKey(week: string | null | undefined): string | null {
  if (!week) return null;
  const key = week.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
}

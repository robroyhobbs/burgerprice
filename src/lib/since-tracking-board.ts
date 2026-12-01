import {
  formatInceptionDelta,
  formatInceptionPercent,
  formatTapeWeekWithYear,
  rankInceptionChanges,
  type InceptionCity,
  type InceptionStanding,
} from "./city-readout";

/**
 * One city on the /rankings Since Tracking Began board.
 * History is the same tape the city page reads. The board does not
 * recompute the first print, the latest print, or the percent rank.
 */
export interface SinceTrackingCity extends InceptionCity {
  state?: string | null;
}

/** One ranked row. Percent change is rankInceptionChanges, biggest gain first. */
export interface SinceTrackingBoardRow {
  rank: number;
  slug: string;
  name: string;
  state: string | null;
  first: InceptionStanding["first"];
  latest: InceptionStanding["latest"];
  /** Latest minus first, in dollars. Same cents the city page prints. */
  delta: number;
  /** Percent change from the first print, one decimal. */
  changePct: number;
  total: number;
}

export interface SinceTrackingBoardFaq {
  q: string;
  /** Plain text for the accordion and FAQPage JSON-LD. */
  a: string;
  /** In-page anchor. The accordion links `linkLabel`; JSON-LD stays plain text. */
  href: string;
  linkLabel: string;
}

export const SINCE_TRACKING_QUESTION =
  "Which cities' burger prices have changed most since tracking began?";

export const SINCE_TRACKING_HREF = "#since-tracking-began";

export const SINCE_TRACKING_LINK_LABEL = "Since Tracking Began";

/**
 * All cities with at least two tracked prints, biggest percent gain first.
 *
 * Order, dollars, and percent are rankInceptionChanges — the same board
 * the city page ranks against. A city with fewer than two prints is left
 * out. Ties on the rounded percent stay in that order (city name, then
 * slug). Null when nobody qualifies. First slug wins.
 */
export function buildSinceTrackingBoard(
  cities: readonly SinceTrackingCity[],
): SinceTrackingBoardRow[] | null {
  const stateBySlug = new Map<string, string | null>();
  for (const city of cities) {
    if (!city.slug || stateBySlug.has(city.slug)) continue;
    stateBySlug.set(city.slug, city.state ?? null);
  }

  const ranked = rankInceptionChanges(cities);
  if (ranked.length === 0) return null;

  return ranked.map((row) => ({
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    state: stateBySlug.get(row.slug) ?? null,
    first: row.first,
    latest: row.latest,
    delta: row.delta,
    changePct: row.changePct,
    total: row.total,
  }));
}

/**
 * Rankings FAQ for the accordion and FAQPage JSON-LD.
 * The leader and the laggard are read off the board rows, so the
 * sentence cannot drift from the table. One city, or a board-wide tie,
 * is named once. Null when the board is hidden.
 */
export function buildSinceTrackingBoardFaq(
  rows: readonly SinceTrackingBoardRow[] | null,
): SinceTrackingBoardFaq | null {
  if (!rows || rows.length === 0) return null;

  const leaders = extremes(rows, "max");
  const laggards = extremes(rows, "min");
  const tied =
    rows.length === 1 ||
    tenths(leaders[0].changePct) === tenths(laggards[0].changePct);

  const lead = tied
    ? tiedSentence(rows)
    : `${extremeClause(leaders, "top")} ${extremeClause(laggards, "bottom")}`;

  return {
    q: SINCE_TRACKING_QUESTION,
    a: `${lead} The tape is on ${SINCE_TRACKING_LINK_LABEL}.`,
    href: SINCE_TRACKING_HREF,
    linkLabel: SINCE_TRACKING_LINK_LABEL,
  };
}

function tiedSentence(rows: readonly SinceTrackingBoardRow[]): string {
  if (rows.length === 1) return `Only city on the board, ${move(rows[0])}`;
  return `Every city on the board is tied. ${rows.map((row) => move(row)).join(" ")}`;
}

function extremeClause(
  group: readonly SinceTrackingBoardRow[],
  pole: "top" | "bottom",
): string {
  const label = poleLabel(group[0].changePct, pole, group.length);
  if (group.length === 1) return `${label}, ${move(group[0])}`;
  return `${label}, tied. ${group.map((row) => move(row)).join(" ")}`;
}

/** One city's move, in the same dollars and percent the city page prints. */
function move(row: SinceTrackingBoardRow): string {
  const week = formatTapeWeekWithYear(row.first.weekOf);
  return (
    `${row.name}: $${row.first.bpi.toFixed(2)} → $${row.latest.bpi.toFixed(2)} ` +
    `since the week of ${week} (${formatInceptionDelta(row.delta)}, ${formatInceptionPercent(row.changePct)}).`
  );
}

function poleLabel(
  changePct: number,
  pole: "top" | "bottom",
  count: number,
): string {
  const sign = tenths(changePct);
  const plural = count > 1;
  if (pole === "top") {
    if (sign > 0) return plural ? "Biggest gains" : "Biggest gain";
    if (sign < 0) return plural ? "Smallest drops" : "Smallest drop";
    return plural ? "Flattest prints" : "Flattest print";
  }
  if (sign < 0) return plural ? "Biggest drops" : "Biggest drop";
  if (sign > 0) return plural ? "Smallest gains" : "Smallest gain";
  return plural ? "Flattest prints" : "Flattest print";
}

function extremes(
  rows: readonly SinceTrackingBoardRow[],
  which: "max" | "min",
): SinceTrackingBoardRow[] {
  const values = rows.map((row) => tenths(row.changePct));
  const target = which === "max" ? Math.max(...values) : Math.min(...values);
  return rows.filter((row) => tenths(row.changePct) === target);
}

function tenths(changePct: number): number {
  return Math.round(changePct * 10);
}

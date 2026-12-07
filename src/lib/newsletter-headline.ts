/**
 * Drop a leading newsletter brand prefix so a surface that adds
 * "BPI Weekly" next to the headline shows the brand once.
 *
 * Matches a leading "BPI Weekly" or "BPI Weekly Newsletter" followed by
 * ":", "—", "–", "-", or "·". Case-insensitive; whitespace around the
 * prefix is ignored. If stripping would leave the headline empty, the
 * original string is returned unchanged.
 */
const BRAND_PREFIX =
  /^bpi\s+weekly(?:\s+newsletter)?\s*[:—–·-]\s*/i;

export function stripNewsletterBrandPrefix(headline: string): string {
  const trimmed = headline.trim();
  if (!BRAND_PREFIX.test(trimmed)) return headline;
  const stripped = trimmed.replace(BRAND_PREFIX, "").trim();
  return stripped ? stripped : headline;
}

/** Rank move the edition description can quote. Matches ShakeupMove. */
export interface EditionMetaMove {
  name: string;
  rank: number;
  spots: number;
}

export interface EditionMetaInput {
  weekOf: string;
  climber?: EditionMetaMove | null;
  slider?: EditionMetaMove | null;
  spread?: {
    cheapest?: { restaurant?: string; city?: string; price?: number } | null;
    mostExpensive?: { restaurant?: string; city?: string; price?: number } | null;
  } | null;
}

/** Search snippets cut around 160 characters. */
export const EDITION_META_MAX = 160;

function metaWeekLabel(weekOf: string): string {
  const d = new Date(weekOf.slice(0, 10) + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return weekOf;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function metaPrice(price: number): string {
  return Number.isInteger(price) ? `$${price}` : `$${price.toFixed(2)}`;
}

/**
 * Older editions store spread cities as "Los Angeles, CA". The rest of
 * the line uses bare city names, so drop a trailing ", XX" state code.
 */
export function shortCityName(city: string): string {
  const short = city.trim().replace(/,\s*[A-Z]{2}$/, "").trim();
  return short || city.trim();
}

function spotsWord(n: number): string {
  return n === 1 ? "1 spot" : `${n} spots`;
}

/** Generic fallback, used when an edition has nothing specific to say. */
export function genericEditionDescription(weekOf: string): string {
  return `Burger Price Index weekly market report for ${weekOf.slice(0, 10)}. Bloomberg Terminal energy, Wendy's drive-thru prices.`;
}

/**
 * Edition-specific meta description: the week, the biggest rank climber
 * and slide, and the burger spread. Clauses drop from the end until the
 * line fits EDITION_META_MAX. Falls back to the generic line.
 */
export function buildEditionMetaDescription(input: EditionMetaInput): string {
  const lead = `BPI Weekly, week of ${metaWeekLabel(input.weekOf)}:`;
  const clauses: string[] = [];

  const moves: string[] = [];
  if (input.climber && input.climber.spots > 0) {
    moves.push(
      `${input.climber.name} climbs ${spotsWord(input.climber.spots)} to #${input.climber.rank}`,
    );
  }
  if (input.slider && input.slider.spots > 0) {
    moves.push(
      `${input.slider.name} slides ${spotsWord(input.slider.spots)} to #${input.slider.rank}`,
    );
  }
  if (moves.length) clauses.push(`${moves.join(", ")}.`);

  const lo = input.spread?.cheapest;
  const hi = input.spread?.mostExpensive;
  if (
    lo && hi &&
    typeof lo.price === "number" && typeof hi.price === "number" &&
    Number.isFinite(lo.price) && Number.isFinite(hi.price) &&
    lo.price > 0 && hi.price > lo.price && lo.city && hi.city
  ) {
    clauses.push(
      `Burger spread ${metaPrice(lo.price)} in ${shortCityName(lo.city)} to ${metaPrice(hi.price)} in ${shortCityName(hi.city)}.`,
    );
  }

  while (clauses.length) {
    const line = `${lead} ${clauses.join(" ")}`;
    if (line.length <= EDITION_META_MAX) return line;
    clauses.pop();
  }
  return genericEditionDescription(input.weekOf);
}

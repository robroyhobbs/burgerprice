/**
 * City readout copy — Bloomberg Terminal × Wendy's.
 * THE READ (this week's print) + On the Tape (recent weeks story).
 */

export interface CityReadInput {
  name: string;
  bpi: number | null;
  changePct: number | null;
  rank: number;
  totalCities: number;
  nationalAvg: number | null;
  diffFromNational: number | null;
}

/**
 * Build a single deadpan sentence summarizing the city's BPI print.
 * Returns null when there's nothing useful to say (no BPI yet).
 */
export function buildCityRead(input: CityReadInput): string | null {
  const { name, bpi, changePct, rank, totalCities, nationalAvg, diffFromNational } =
    input;

  if (bpi == null) return null;

  const parts: string[] = [];

  parts.push(`${name} prints $${bpi.toFixed(2)}`);

  if (rank > 0 && totalCities > 0) {
    parts.push(`#${rank} of ${totalCities} on the tape`);
  }

  let sentence = parts.join(", ");

  if (diffFromNational != null && nationalAvg != null) {
    if (diffFromNational === 0) {
      sentence += ` — flat to the national $${nationalAvg.toFixed(2)}`;
    } else if (diffFromNational > 0) {
      sentence += ` — ${diffFromNational}% above the national $${nationalAvg.toFixed(2)}`;
    } else {
      sentence += ` — ${Math.abs(diffFromNational)}% below the national $${nationalAvg.toFixed(2)}`;
    }
  }

  if (changePct != null && changePct !== 0 && !Number.isNaN(changePct)) {
    const abs = Math.abs(changePct).toFixed(1);
    if (changePct > 0) {
      sentence += `, rallying ${abs}% on the week`;
    } else {
      sentence += `, easing ${abs}% on the week`;
    }
  } else if (changePct === 0) {
    sentence += `, unchanged on the week`;
  }

  sentence += ". The drive-thru doesn't care about your feelings.";

  return sentence;
}

/** One week's print for the recent-history strip. */
export interface TapePrint {
  weekOf: string;
  bpi: number;
  /** WoW % vs prior week when known. */
  changePct: number | null;
}

export type SnapshotLike = {
  week_of: string;
  bpi_score: number;
  change_pct: number | null;
};

function weekKey(weekOf: string): string {
  return String(weekOf ?? "").slice(0, 10);
}

/**
 * Inclusive week cutoff. Null means the full tape. `false` means `asOf`
 * was passed and is not a date, so the read must not fall through to latest.
 */
function asOfCutoff(asOf: string | null | undefined): string | null | false {
  if (asOf == null) return null;
  const key = weekKey(asOf);
  return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : false;
}

/**
 * Valid prints, oldest week first. The trading range and the record check
 * both read this series: finite, positive BPI. Does not mutate history.
 * Ties on a week keep input order, so the later row is the latest print.
 * `asOf` drops prints after that week. A value that is not a date yields
 * no prints.
 */
export function selectTrackedPrints(
  history: readonly SnapshotLike[] | null | undefined,
  asOf?: string | null,
): SnapshotLike[] {
  const cutoff = asOfCutoff(asOf);
  if (cutoff === false) return [];
  return (history ?? [])
    .filter((s) => {
      const week = weekKey(s.week_of);
      return (
        Number.isFinite(s.bpi_score) &&
        s.bpi_score > 0 &&
        week.length > 0 &&
        (cutoff == null || week <= cutoff)
      );
    })
    .sort((a, b) => weekKey(a.week_of).localeCompare(weekKey(b.week_of)));
}

/** Month tracking began, e.g. "Dec 2025". */
export function formatTrackingBegan(weekOf: string): string {
  const day = weekKey(weekOf);
  const d = new Date(`${day}T00:00:00`);
  if (!day || Number.isNaN(d.getTime())) return day || weekOf;
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

/**
 * Last N weeks from ascending snapshot history (same series the chart uses).
 * Returns [] when there isn't enough history for a story.
 */
export function sliceRecentTape(
  history: SnapshotLike[],
  limit = 5,
): TapePrint[] {
  if (!history || history.length < 2) return [];
  const slice = history.slice(-Math.max(2, limit));
  return slice.map((s) => ({
    weekOf: s.week_of,
    bpi: s.bpi_score,
    changePct: s.change_pct,
  }));
}

/**
 * One Bloomberg×Wendy's sentence about the multi-week trend.
 */
export function buildTapeStory(
  cityName: string,
  prints: TapePrint[],
): string | null {
  if (prints.length < 2) return null;

  const first = prints[0];
  const last = prints[prints.length - 1];
  if (!(first.bpi > 0) || Number.isNaN(first.bpi) || Number.isNaN(last.bpi)) {
    return null;
  }

  const netPct = Math.round(((last.bpi - first.bpi) / first.bpi) * 1000) / 10;
  const weeks = prints.length;

  let up = 0;
  let down = 0;
  for (let i = 1; i < prints.length; i++) {
    const delta = prints[i].bpi - prints[i - 1].bpi;
    if (delta > 0.005) up++;
    else if (delta < -0.005) down++;
  }

  if (Math.abs(netPct) < 0.15) {
    return `${weeks}-week tape: ${cityName} stuck near $${last.bpi.toFixed(2)} — range-bound at the window, feelings optional.`;
  }

  if (netPct > 0) {
    const green =
      up > 0 ? `, ${up} green print${up === 1 ? "" : "s"}` : "";
    return `${weeks}-week tape: ${cityName} climbed $${first.bpi.toFixed(2)} → $${last.bpi.toFixed(2)} (+${netPct.toFixed(1)}%)${green}. Your wallet filed the complaint; the menu didn't care.`;
  }

  const soft =
    down > 0 ? `, ${down} soft print${down === 1 ? "" : "s"}` : "";
  return `${weeks}-week tape: ${cityName} eased $${first.bpi.toFixed(2)} → $${last.bpi.toFixed(2)} (${netPct.toFixed(1)}%)${soft}. Relief at the window — don't get used to it.`;
}

/** Short week label for the tape strip (e.g. "Jan 5"). */
export function formatTapeWeek(weekOf: string): string {
  const d = new Date(weekOf + "T00:00:00");
  if (Number.isNaN(d.getTime())) return weekOf;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** Full-history trading range for a city (Bloomberg-style 52-week range). */
export interface TradingRange {
  low: { weekOf: string; bpi: number };
  high: { weekOf: string; bpi: number };
  last: { weekOf: string; bpi: number };
  firstWeekOf: string;
  weeks: number;
  /** 0 = at the low, 1 = at the high. */
  position: number;
  /** % the latest print sits below the high (>= 0). */
  offHighPct: number;
  /** % the latest print sits above the low (>= 0). */
  offLowPct: number;
}

/**
 * Tracked prints required before the city record FAQ is worth printing.
 * The on-page Trading Range block still waits for three (buildTradingRange's
 * default). Both read the same series.
 */
export const CITY_RECORD_FAQ_MIN_PRINTS = 2;

/**
 * Low / high / current across every tracked week. Ties resolve to the most
 * recent week so "fresh high" reads correctly. Needs `minPrints` valid prints
 * (default 3, the city-page trading range). Uses selectTrackedPrints, the same
 * series classifyRecordPrint reads.
 */
export function buildTradingRange(
  history: readonly SnapshotLike[] | null | undefined,
  minPrints = 3,
): TradingRange | null {
  const prints = selectTrackedPrints(history);
  if (prints.length < minPrints) return null;

  let low = prints[0];
  let high = prints[0];
  for (const s of prints) {
    if (s.bpi_score <= low.bpi_score) low = s;
    if (s.bpi_score >= high.bpi_score) high = s;
  }
  const last = prints[prints.length - 1];
  const span = high.bpi_score - low.bpi_score;
  const round1 = (n: number) => Math.round(n * 10) / 10;

  return {
    low: { weekOf: low.week_of, bpi: low.bpi_score },
    high: { weekOf: high.week_of, bpi: high.bpi_score },
    last: { weekOf: last.week_of, bpi: last.bpi_score },
    firstWeekOf: prints[0].week_of,
    weeks: prints.length,
    position: span > 0 ? (last.bpi_score - low.bpi_score) / span : 0.5,
    offHighPct: round1(((high.bpi_score - last.bpi_score) / high.bpi_score) * 100),
    offLowPct: round1(((last.bpi_score - low.bpi_score) / low.bpi_score) * 100),
  };
}

/**
 * Whether the latest print is the range high or low.
 *
 * Same rule as the trading-range sentence: a tie belongs to the most recent
 * week, so a print that merely matches an earlier extreme still counts.
 * A flat tape (high week and low week are the same print) reads as a high.
 * classifyRecordPrint is stricter — a new extreme after eight prior weeks —
 * and does not drive this.
 */
export function tradingRangeExtreme(r: TradingRange): "high" | "low" | null {
  if (r.last.weekOf === r.high.weekOf) return "high";
  if (r.last.weekOf === r.low.weekOf) return "low";
  return null;
}

/** "Nov 16, 2026". Same calendar day as formatTapeWeek, with the year. */
export function formatTapeWeekWithYear(weekOf: string): string {
  const d = new Date(weekOf + "T00:00:00");
  if (Number.isNaN(d.getTime())) return weekOf;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * FAQ answer for the city's record high and low.
 * Null when fewer than two tracked prints — nothing to call a range.
 * Dollars, weeks, and the record sentence all come from buildTradingRange,
 * the same series the Trading Range block renders.
 */
export function buildCityRecordFaqAnswer(
  cityName: string,
  history: readonly SnapshotLike[] | null | undefined,
): string | null {
  const range = buildTradingRange(history, CITY_RECORD_FAQ_MIN_PRINTS);
  if (!range) return null;

  const answer =
    `${cityName}'s record-high BPI is $${range.high.bpi.toFixed(2)} (week of ${formatTapeWeekWithYear(range.high.weekOf)}) ` +
    `and its record low is $${range.low.bpi.toFixed(2)} (week of ${formatTapeWeekWithYear(range.low.weekOf)}), ` +
    `across ${range.weeks} weekly prints since tracking began in ${formatTrackingBegan(range.firstWeekOf)}.`;

  const extreme = tradingRangeExtreme(range);
  if (extreme === "high") {
    return `${answer} This week's $${range.last.bpi.toFixed(2)} is the record high.`;
  }
  if (extreme === "low") {
    return `${answer} This week's $${range.last.bpi.toFixed(2)} is the record low.`;
  }
  return answer;
}

/** One sentence on where the latest print sits in the full range. */
export function buildTradingRangeStory(
  cityName: string,
  r: TradingRange,
): string {
  const since = formatTrackingBegan(r.firstWeekOf);
  const extreme = tradingRangeExtreme(r);
  if (extreme === "high") {
    return `${cityName} is printing its highest burger since tracking began ${since}. Record territory, and not the fun kind.`;
  }
  if (extreme === "low") {
    return `${cityName} is printing its cheapest burger since tracking began ${since}. Rare good news at the window.`;
  }
  if (r.position >= 0.75) {
    return `${cityName} sits ${r.offHighPct.toFixed(1)}% below its ${formatTapeWeek(r.high.weekOf)} high: near the top of its range.`;
  }
  if (r.position <= 0.25) {
    return `${cityName} sits ${r.offLowPct.toFixed(1)}% above its ${formatTapeWeek(r.low.weekOf)} low: near the bottom of its range.`;
  }
  return `${cityName} sits mid-range: ${r.offHighPct.toFixed(1)}% off the high, ${r.offLowPct.toFixed(1)}% above the low.`;
}

/** Tracked prints in the 4-week average. The city page hides the line below this. */
export const FOUR_WEEK_AVERAGE_PRINTS = 4;

export type StreakDirection = "up" | "down" | "flat";

export interface PrintStreak {
  direction: StreakDirection;
  /**
   * Consecutive prints that moved this way. Flat is always 1: a flat print
   * breaks the run, and the line does not count a flat streak.
   */
  length: number;
}

/**
 * Current run of weekly prints moving the same way.
 *
 * Reads selectTrackedPrints, oldest week first — the same series as the
 * Trading Range. Each print is strictly above, strictly below, or equal to
 * the prior print. Equal is flat and ends an up or down run. A missing
 * collection week is not a print, so it does not break the run. Null when
 * fewer than two tracked prints. `asOf` reads the series through that week.
 */
export function buildPrintStreak(
  history: readonly SnapshotLike[] | null | undefined,
  asOf?: string | null,
): PrintStreak | null {
  const prints = selectTrackedPrints(history, asOf);
  if (prints.length < 2) return null;

  const last = prints.length - 1;
  const delta = prints[last].bpi_score - prints[last - 1].bpi_score;
  if (delta === 0) return { direction: "flat", length: 1 };

  const direction: StreakDirection = delta > 0 ? "up" : "down";
  let length = 1;
  for (let i = last - 1; i >= 1; i--) {
    const step = prints[i].bpi_score - prints[i - 1].bpi_score;
    if (step === 0) break;
    const stepDirection: StreakDirection = step > 0 ? "up" : "down";
    if (stepDirection !== direction) break;
    length++;
  }
  return { direction, length };
}

/** "Up 3 straight prints" / "Down 2 straight prints" / "Flat vs last print". */
export function formatPrintStreak(streak: PrintStreak): string {
  if (streak.direction === "flat") return "Flat vs last print";
  const label = streak.direction === "up" ? "Up" : "Down";
  const noun = streak.length === 1 ? "print" : "prints";
  return `${label} ${streak.length} straight ${noun}`;
}

export interface FourWeekAverage {
  /** Mean of the latest four tracked prints, rounded to cents. */
  average: number;
  latest: number;
  /** Latest print minus the rounded average, in cents. Positive is above. */
  delta: number;
}

function toCents(amount: number): number {
  return Math.round(amount * 100);
}

/**
 * 4-week average BPI. The window is the latest four tracked prints,
 * including this print. Null below four prints. The mean is taken in
 * cents so a half-cent average rounds to the dollar the sentence prints.
 * Delta is this print minus that rounded average. `asOf` reads the series
 * through that week, so a later print cannot move an archived issue.
 */
export function buildFourWeekAverage(
  history: readonly SnapshotLike[] | null | undefined,
  asOf?: string | null,
): FourWeekAverage | null {
  const prints = selectTrackedPrints(history, asOf);
  if (prints.length < FOUR_WEEK_AVERAGE_PRINTS) return null;

  const cents = prints
    .slice(-FOUR_WEEK_AVERAGE_PRINTS)
    .map((print) => toCents(print.bpi_score));
  const sum = cents.reduce((total, value) => total + value, 0);
  const averageCents = Math.round(sum / FOUR_WEEK_AVERAGE_PRINTS);
  const latestCents = cents[cents.length - 1];
  return {
    average: averageCents / 100,
    latest: latestCents / 100,
    delta: (latestCents - averageCents) / 100,
  };
}

/** "4-week average $18.10; this print is $0.26 above it." */
export function formatFourWeekAverage(avg: FourWeekAverage): string {
  const head = `4-week average $${avg.average.toFixed(2)}`;
  if (avg.delta === 0) return `${head}; this print is flat to it.`;
  const side = avg.delta > 0 ? "above" : "below";
  return `${head}; this print is $${Math.abs(avg.delta).toFixed(2)} ${side} it.`;
}

export interface MomentumReadout {
  streakLine: string | null;
  averageLine: string | null;
}

/** On-page Momentum copy. Same strings the city FAQ answer uses. */
export function buildMomentumReadout(
  history: readonly SnapshotLike[] | null | undefined,
  asOf?: string | null,
): MomentumReadout {
  const streak = buildPrintStreak(history, asOf);
  const average = buildFourWeekAverage(history, asOf);
  return {
    streakLine: streak ? formatPrintStreak(streak) : null,
    averageLine: average ? formatFourWeekAverage(average) : null,
  };
}

/**
 * FAQ answer for the city's current streak and, once four prints exist,
 * the 4-week average. Null when there is no streak to report.
 */
export function buildCityMomentumFaq(
  cityName: string,
  history: readonly SnapshotLike[] | null | undefined,
  asOf?: string | null,
): { q: string; a: string } | null {
  const { streakLine, averageLine } = buildMomentumReadout(history, asOf);
  if (!streakLine) return null;
  const a = averageLine ? `${streakLine}. ${averageLine}` : `${streakLine}.`;
  return {
    q: `Is ${cityName}'s Burger Price Index trending up or down?`,
    a,
  };
}

/**
 * Prior tracked weeks required before a print can set a record.
 * A new city's first prints are not records.
 */
export const RECORD_MIN_PRIOR_WEEKS = 8;

export interface RecordPrint {
  direction: "high" | "low";
  bpi: number;
  weekOf: string;
  /** Extreme among earlier weeks only. */
  priorExtreme: number;
  priorWeeks: number;
  /** First tracked week in the series. */
  firstWeekOf: string;
}

/**
 * Latest print versus every earlier tracked week.
 *
 * Record high: strictly above the prior max. Record low: strictly below
 * the prior min. A tie with that extreme is not a record. buildTradingRange
 * still lets the latest week win a tie so the city page can call it the
 * high of the range; this helper does not.
 *
 * Needs at least `minPriorWeeks` earlier weeks (default 8). History is the
 * same series the city page trading range uses.
 */
export function classifyRecordPrint(
  history: readonly SnapshotLike[] | null | undefined,
  minPriorWeeks = RECORD_MIN_PRIOR_WEEKS,
): RecordPrint | null {
  const prints = selectTrackedPrints(history);
  if (prints.length === 0) return null;

  const last = prints[prints.length - 1];
  const lastWeek = weekKey(last.week_of);
  const prior = prints.filter((s) => weekKey(s.week_of) < lastWeek);
  const priorWeeks = new Set(prior.map((s) => weekKey(s.week_of))).size;
  if (prior.length === 0 || priorWeeks < minPriorWeeks) return null;

  let priorMax = prior[0].bpi_score;
  let priorMin = prior[0].bpi_score;
  for (const s of prior) {
    if (s.bpi_score > priorMax) priorMax = s.bpi_score;
    if (s.bpi_score < priorMin) priorMin = s.bpi_score;
  }

  const firstWeekOf = prints[0].week_of;
  if (last.bpi_score > priorMax) {
    return {
      direction: "high",
      bpi: last.bpi_score,
      weekOf: last.week_of,
      priorExtreme: priorMax,
      priorWeeks,
      firstWeekOf,
    };
  }
  if (last.bpi_score < priorMin) {
    return {
      direction: "low",
      bpi: last.bpi_score,
      weekOf: last.week_of,
      priorExtreme: priorMin,
      priorWeeks,
      firstWeekOf,
    };
  }
  return null;
}

export interface CityRecordPrint {
  slug: string;
  name: string;
  state: string;
  direction: "high" | "low";
  bpi: number;
  weekOf: string;
  priorExtreme: number;
  /** "Dec 2025" */
  sinceLabel: string;
}

export interface RecordCityInput {
  city: { slug: string; name: string; state: string };
  history: readonly SnapshotLike[] | null | undefined;
}

/**
 * Cities whose own latest print is a record on the newest week in the set.
 * A record from an older week stays off this board. Highs are priciest
 * first; lows are cheapest first.
 */
export function findRecordPrints(cities: readonly RecordCityInput[]): {
  highs: CityRecordPrint[];
  lows: CityRecordPrint[];
} {
  let latest = "";
  for (const city of cities) {
    for (const snap of selectTrackedPrints(city.history)) {
      const week = weekKey(snap.week_of);
      if (week > latest) latest = week;
    }
  }

  const highs: CityRecordPrint[] = [];
  const lows: CityRecordPrint[] = [];
  for (const city of cities) {
    const record = classifyRecordPrint(city.history);
    if (!record || weekKey(record.weekOf) !== latest) continue;
    const item: CityRecordPrint = {
      slug: city.city.slug,
      name: city.city.name,
      state: city.city.state,
      direction: record.direction,
      bpi: record.bpi,
      weekOf: record.weekOf,
      priorExtreme: record.priorExtreme,
      sinceLabel: formatTrackingBegan(record.firstWeekOf),
    };
    if (record.direction === "high") highs.push(item);
    else lows.push(item);
  }

  const byName = (a: CityRecordPrint, b: CityRecordPrint) =>
    a.name.localeCompare(b.name) || a.slug.localeCompare(b.slug);
  highs.sort((a, b) => b.bpi - a.bpi || byName(a, b));
  lows.sort((a, b) => a.bpi - b.bpi || byName(a, b));
  return { highs, lows };
}

/**
 * Records set on one edition week. Prints after `weekOf` are dropped, then
 * findRecordPrints runs on what's left, so an archived issue never sees a
 * later week. If nobody printed on `weekOf`, the newest week left is earlier
 * and those records are dropped — this issue only reports its own week.
 * Pass the result through filterRecordPrintsBySameStore before claiming it:
 * a new extreme can be basket mix while same-store prices went the other way.
 */
export function findRecordPrintsForWeek(
  cities: readonly RecordCityInput[],
  weekOf: string,
): { highs: CityRecordPrint[]; lows: CityRecordPrint[] } {
  const week = weekKey(weekOf);
  const { highs, lows } = findRecordPrints(
    cities.map((city) => ({
      city: city.city,
      history: (city.history ?? []).filter(
        (snap) => weekKey(snap.week_of) <= week,
      ),
    })),
  );
  return {
    highs: highs.filter((item) => weekKey(item.weekOf) === week),
    lows: lows.filter((item) => weekKey(item.weekOf) === week),
  };
}

/**
 * Enough of a same-store read to judge a record.
 * `sameStore` is the average WoW % at restaurants on both tapes.
 * Null means the week was checked and no spots carried over.
 */
export type SameStoreRecordRead = {
  slug: string;
  sameStore: number | null;
};

function isSameStoreReadMap(
  sameStore:
    | ReadonlyMap<string, SameStoreRecordRead>
    | Iterable<SameStoreRecordRead>,
): sameStore is ReadonlyMap<string, SameStoreRecordRead> {
  return sameStore instanceof Map;
}

/**
 * Keep a record only when same-store data backs its direction.
 *
 * Highs stay when that city's same-store WoW change is above zero.
 * Lows stay when it is below zero. A flat change backs neither. A city
 * missing from `sameStore`, or present with a null change, keeps its
 * record — there is no same-store number to contradict it.
 *
 * `sameStore` is buildWeekSameStoreReads for the record week, or any
 * list of those reads. Lookup uses the read's slug, not the map key.
 * Order from findRecordPrintsForWeek is unchanged.
 */
export function filterRecordPrintsBySameStore(
  records: {
    highs: readonly CityRecordPrint[];
    lows: readonly CityRecordPrint[];
  },
  sameStore?:
    | ReadonlyMap<string, SameStoreRecordRead>
    | Iterable<SameStoreRecordRead>
    | null,
): { highs: CityRecordPrint[]; lows: CityRecordPrint[] } {
  const bySlug = new Map<string, number | null>();
  const reads: Iterable<SameStoreRecordRead> =
    sameStore == null
      ? []
      : isSameStoreReadMap(sameStore)
        ? sameStore.values()
        : sameStore;
  for (const read of reads) {
    if (!read || typeof read.slug !== "string" || read.slug.length === 0) {
      continue;
    }
    const change = read.sameStore;
    bySlug.set(
      read.slug,
      typeof change === "number" && Number.isFinite(change) ? change : null,
    );
  }

  const keep = (item: CityRecordPrint) => {
    if (!bySlug.has(item.slug)) return true;
    const change = bySlug.get(item.slug);
    if (change == null) return true;
    return item.direction === "high" ? change > 0 : change < 0;
  };

  return {
    highs: records.highs.filter(keep),
    lows: records.lows.filter(keep),
  };
}

export type RecordPrintToken =
  | { type: "text"; text: string }
  | { type: "city"; slug: string; name: string };

/**
 * One callout line. Null when there is nothing to say.
 * Cities stay in the order given (findRecordPrints already sorted them).
 * A shared tracking-began month is stated once; different months stay
 * next to their city.
 */
export function recordPrintTokens(
  direction: "high" | "low",
  cities: readonly Pick<CityRecordPrint, "slug" | "name" | "bpi" | "sinceLabel">[],
): RecordPrintToken[] | null {
  if (cities.length === 0) return null;

  const phrase = direction === "high" ? "highest" : "lowest";
  const label = direction === "high" ? "Record high: " : "Record low: ";
  const sameSince = cities.every((c) => c.sinceLabel === cities[0].sinceLabel);
  const tokens: RecordPrintToken[] = [];
  const pushText = (text: string) => {
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === "text") prev.text += text;
    else tokens.push({ type: "text", text });
  };

  pushText(label);
  cities.forEach((city, i) => {
    if (i > 0) pushText(", ");
    tokens.push({ type: "city", slug: city.slug, name: city.name });
    const price = `$${city.bpi.toFixed(2)}`;
    if (sameSince) {
      pushText(`, ${price}`);
    } else {
      pushText(
        `, ${price}, ${phrase} print since tracking began (${city.sinceLabel})`,
      );
    }
  });

  if (sameSince) {
    const plural = cities.length === 1 ? "print" : "prints";
    pushText(`, ${phrase} ${plural} since tracking began (${cities[0].sinceLabel}).`);
  } else {
    pushText(".");
  }
  return tokens;
}

/** Plain-text form of recordPrintTokens, for tests and captions. */
export function formatRecordPrintLine(
  direction: "high" | "low",
  cities: readonly Pick<CityRecordPrint, "slug" | "name" | "bpi" | "sinceLabel">[],
): string | null {
  const tokens = recordPrintTokens(direction, cities);
  if (!tokens) return null;
  return tokens
    .map((token) => (token.type === "text" ? token.text : token.name))
    .join("");
}

type RecordWatchCities = {
  highs: readonly Pick<CityRecordPrint, "slug" | "name" | "bpi" | "sinceLabel">[];
  lows: readonly Pick<CityRecordPrint, "slug" | "name" | "bpi" | "sinceLabel">[];
};

/**
 * Plain text of the high line, then the low line. Same sentences as
 * /rankings. Null when that week set no record.
 */
export function formatRecordWatchCopy(records: RecordWatchCities): string | null {
  const lines = [
    formatRecordPrintLine("high", records.highs),
    formatRecordPrintLine("low", records.lows),
  ].filter((line): line is string => line != null);
  return lines.length > 0 ? lines.join(" ") : null;
}

export const RECORD_WATCH_FAQ_QUESTION =
  "Which cities set a record high or low this week?";

/** Homepage FAQ entry. Null when formatRecordWatchCopy has nothing to say. */
export function buildRecordWatchFaq(
  records: RecordWatchCities,
): { q: string; a: string } | null {
  const a = formatRecordWatchCopy(records);
  if (!a) return null;
  return { q: RECORD_WATCH_FAQ_QUESTION, a };
}

/**
 * Tracked prints required before a city has a since-tracking-began change.
 * One print is the open; there is nothing to compare.
 */
export const INCEPTION_MIN_PRINTS = 2;

/**
 * Tracked prints required before a city is ranked on Since Tracking Began.
 * Fewer than this and the city is listed as joined, not ranked. Records
 * still need eight prior weeks, streaks two prints, the 4-week average
 * four, and the rank range three — those gates are unchanged.
 */
export const SINCE_TRACKING_RANK_MIN_PRINTS = 8;

export interface InceptionChange {
  first: { weekOf: string; bpi: number };
  latest: { weekOf: string; bpi: number };
  /** Latest minus first, in dollars, rounded to cents. */
  delta: number;
  /**
   * Percent change from the first print, one decimal.
   * A half-tenth follows Math.round (halfway rounds toward +∞).
   */
  changePct: number;
}

export interface InceptionCity {
  slug: string;
  name: string;
  history: readonly SnapshotLike[] | null | undefined;
}

export interface InceptionStanding extends InceptionChange {
  slug: string;
  name: string;
  /** 1 = biggest percent gain. */
  rank: number;
  total: number;
}

export interface InceptionReadout {
  slug: string;
  name: string;
  first: InceptionChange["first"];
  latest: InceptionChange["latest"];
  delta: number;
  changePct: number;
  rank: number;
  total: number;
  leaderName: string;
  leaderChangePct: number;
  /** The city behind the leader, when this city is the leader and another is ranked. */
  nextName: string | null;
  nextChangePct: number | null;
  /** Same sentence the city FAQ answer uses. */
  sentence: string;
}

/**
 * Signed dollar move, cents: "+$0.84", "-$4.46", or "$0.00".
 */
export function formatInceptionDelta(delta: number): string {
  const cents = Math.round(delta * 100);
  const abs = (Math.abs(cents) / 100).toFixed(2);
  if (cents > 0) return `+$${abs}`;
  if (cents < 0) return `-$${abs}`;
  return "$0.00";
}

/**
 * Signed percent, one decimal: "+5.8%", "-30.0%", or "0.0%".
 */
export function formatInceptionPercent(changePct: number): string {
  const tenths = Math.round(changePct * 10);
  const abs = (Math.abs(tenths) / 10).toFixed(1);
  if (tenths > 0) return `+${abs}%`;
  if (tenths < 0) return `-${abs}%`;
  return "0.0%";
}

/**
 * Change from a city's own earliest tracked print to its latest.
 * Dollars are the cent-rounded prints, so the move matches the prices
 * the sentence shows. Null below two valid prints.
 * `asOf` reads the series through that week. Omit it for the latest print.
 */
export function buildInceptionChange(
  history: readonly SnapshotLike[] | null | undefined,
  asOf?: string | null,
): InceptionChange | null {
  const prints = selectTrackedPrints(history, asOf);
  if (prints.length < INCEPTION_MIN_PRINTS) return null;

  const first = prints[0];
  const latest = prints[prints.length - 1];
  const firstCents = Math.round(first.bpi_score * 100);
  const latestCents = Math.round(latest.bpi_score * 100);
  if (firstCents <= 0) return null;

  const deltaCents = latestCents - firstCents;
  return {
    first: { weekOf: weekKey(first.week_of), bpi: firstCents / 100 },
    latest: { weekOf: weekKey(latest.week_of), bpi: latestCents / 100 },
    delta: deltaCents / 100,
    changePct: Math.round((deltaCents / firstCents) * 1000) / 10,
  };
}

/**
 * Rank cities by percent change since each city's own first print.
 * Biggest gain is #1. A city with fewer than eight tracked prints is left
 * out of the board and the total — a short tape is not a long-run rank.
 * Ties on the rounded percent break by city name, then slug, so ranks stay
 * unique. First slug wins.
 * `asOf` reads each tape through that week. Omit it for the latest print.
 * A value that is not a date ranks nobody.
 */
export function rankInceptionChanges(
  cities: readonly InceptionCity[],
  asOf?: string | null,
): InceptionStanding[] {
  const pending: Omit<InceptionStanding, "rank" | "total">[] = [];
  const seen = new Set<string>();

  for (const city of cities) {
    if (!city.slug || seen.has(city.slug)) continue;
    seen.add(city.slug);
    if (
      selectTrackedPrints(city.history, asOf).length <
      SINCE_TRACKING_RANK_MIN_PRINTS
    ) {
      continue;
    }
    const change = buildInceptionChange(city.history, asOf);
    if (!change) continue;
    pending.push({ slug: city.slug, name: city.name, ...change });
  }

  pending.sort((a, b) => {
    const byPct = Math.round(b.changePct * 10) - Math.round(a.changePct * 10);
    if (byPct !== 0) return byPct;
    const byName = a.name.localeCompare(b.name);
    if (byName !== 0) return byName;
    return a.slug.localeCompare(b.slug);
  });

  return pending.map((row, index) => ({
    ...row,
    rank: index + 1,
    total: pending.length,
  }));
}

/**
 * One city's place on the since-tracking-began board.
 * Null when that city has fewer than eight tracked prints.
 * The sentence is the line the city block, the FAQ, and FAQPage JSON-LD print.
 * The rank reads "of N ranked" — N is cities on the board, not every city
 * that has joined.
 */
export function buildInceptionReadout(
  cities: readonly InceptionCity[],
  slug: string,
): InceptionReadout | null {
  const ranked = rankInceptionChanges(cities);
  const index = ranked.findIndex((row) => row.slug === slug);
  if (index === -1) return null;

  const self = ranked[index];
  const leader = ranked[0];
  const next = index === 0 ? (ranked[1] ?? null) : null;
  return {
    slug: self.slug,
    name: self.name,
    first: self.first,
    latest: self.latest,
    delta: self.delta,
    changePct: self.changePct,
    rank: self.rank,
    total: self.total,
    leaderName: leader.name,
    leaderChangePct: leader.changePct,
    nextName: next?.name ?? null,
    nextChangePct: next?.changePct ?? null,
    sentence: formatInceptionSentence(self, leader, next),
  };
}

export function buildCityInceptionFaq(
  cities: readonly InceptionCity[],
  slug: string,
): { q: string; a: string } | null {
  const readout = buildInceptionReadout(cities, slug);
  if (!readout) return null;
  return {
    q: `How much has ${readout.name}'s Burger Price Index changed since tracking began?`,
    a: readout.sentence,
  };
}

function formatInceptionSentence(
  self: InceptionStanding,
  leader: InceptionStanding,
  next: InceptionStanding | null,
): string {
  const week = formatTapeWeekWithYear(weekKey(self.first.weekOf));
  const move =
    `${self.name}: $${self.first.bpi.toFixed(2)} → $${self.latest.bpi.toFixed(2)} ` +
    `since the week of ${week} (${formatInceptionDelta(self.delta)}, ${formatInceptionPercent(self.changePct)}).`;
  const place = `#${self.rank} of ${self.total} ranked`;
  if (self.rank === 1) {
    if (!next) return `${move} ${place}.`;
    return `${move} ${place}; ${next.name} is next at ${formatInceptionPercent(next.changePct)}.`;
  }
  return `${move} ${place}; ${leader.name} leads at ${formatInceptionPercent(leader.changePct)}.`;
}

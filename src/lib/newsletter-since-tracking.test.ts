import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";
import type { SnapshotLike } from "./city-readout.ts";
import type {
  SinceTrackingToken,
  SinceTrackingWeekCity,
} from "./newsletter-since-tracking.ts";

register(new URL("./ts-resolve-hook.mjs", import.meta.url));

const {
  buildSinceTrackingBriefForWeek,
  formatSinceTrackingBrief,
  sinceTrackingBriefTokens,
  NEWSLETTER_SINCE_TRACKING_HREF,
} = await import("./newsletter-since-tracking.ts");
const { buildSinceTrackingBoard } = await import("./since-tracking-board.ts");

const WEEK = "2026-11-30";
const PRIOR = "2026-11-23";
const DECOY_WEEK = "2026-12-07";

/**
 * First print (2025-12-22) and the Nov 23 / Nov 30 prints from
 * https://burgerprice.com/data/bpi.json as of Dec 1, 2026 (latest_week
 * 2026-11-30). Middles are not real prints. The percent uses only the
 * first print and the latest print on or before the issue week; the
 * extra rows exist so the eight-print rank gate is met.
 */
const LIVE: {
  slug: string;
  name: string;
  state: string;
  first: number;
  nov23: number;
  nov30: number;
}[] = [
  { slug: "austin-tx", name: "Austin", state: "TX", first: 14.87, nov23: 11.62, nov30: 10.41 },
  { slug: "boston-ma", name: "Boston", state: "MA", first: 16.68, nov23: 18.36, nov30: 16.14 },
  { slug: "chicago-il", name: "Chicago", state: "IL", first: 14.54, nov23: 13.68, nov30: 15.38 },
  { slug: "los-angeles-ca", name: "Los Angeles", state: "CA", first: 16.1, nov23: 15.5, nov30: 15.16 },
  { slug: "nashville-tn", name: "Nashville", state: "TN", first: 15.79, nov23: 11.09, nov30: 11.26 },
  { slug: "new-orleans-la", name: "New Orleans", state: "LA", first: 13.39, nov23: 12.55, nov30: 13.56 },
  { slug: "new-york-ny", name: "New York", state: "NY", first: 21.21, nov23: 21.84, nov30: 19.93 },
  { slug: "portland-or", name: "Portland", state: "OR", first: 12.85, nov23: 12.66, nov30: 10.71 },
  { slug: "san-francisco-ca", name: "San Francisco", state: "CA", first: 16.72, nov23: 16.86, nov30: 16.12 },
  { slug: "seattle-wa", name: "Seattle", state: "WA", first: 17.92, nov23: 14.41, nov30: 15.3 },
];

const FILLERS = [
  "2026-01-05",
  "2026-01-12",
  "2026-01-19",
  "2026-01-26",
  "2026-02-02",
  "2026-02-09",
];

const NOV30_LINE =
  "Since tracking began (Dec 22, 2025): best Chicago +5.8%, worst Austin -30.0%.";
const NOV23_LINE =
  "Since tracking began (Dec 22, 2025): best Boston +10.1%, worst Nashville -29.8%.";

function print(weekOf: string, bpi: number): SnapshotLike {
  return { week_of: weekOf, bpi_score: bpi, change_pct: null };
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function weekly(scores: number[], start = "2025-12-22"): SnapshotLike[] {
  return scores.map((bpi, i) => print(addDays(start, i * 7), bpi));
}

function weekCity(
  slug: string,
  name: string,
  history: SnapshotLike[] | null,
  state = "XX",
): SinceTrackingWeekCity {
  return { city: { slug, name, state }, history };
}

function citySlugs(tokens: readonly SinceTrackingToken[]): string[] {
  return tokens.flatMap((token) => (token.type === "city" ? [token.slug] : []));
}

/** Live endpoints, filler rows, and a Dec 7 print that flips both poles. */
function liveCities(): SinceTrackingWeekCity[] {
  const cities = LIVE.map((city) => {
    const history = [
      print("2025-12-22", city.first),
      ...FILLERS.map((week) => print(week, 100)),
      print(PRIOR, city.nov23),
      print(
        city.slug === "chicago-il" ? `${WEEK}T00:00:00.000Z` : WEEK,
        city.nov30,
      ),
    ];
    if (city.slug === "austin-tx") history.push(print(DECOY_WEEK, 22));
    if (city.slug === "chicago-il") history.push(print(DECOY_WEEK, 7));
    return weekCity(city.slug, city.name, history, city.state);
  });
  cities.push(
    weekCity(
      "chicago-il",
      "Not Chicago",
      [
        print("2025-12-22", 10),
        ...FILLERS.map((week) => print(week, 10)),
        print(PRIOR, 10),
        print(WEEK, 50),
      ],
      "ZZ",
    ),
  );
  return cities;
}

function asBoard(cities: readonly SinceTrackingWeekCity[]) {
  return cities.map((entry) => ({
    slug: entry.city.slug,
    name: entry.city.name,
    state: entry.city.state,
    history: entry.history,
  }));
}

/** Eight prints. Middles are 100 so a wrong endpoint cannot pass. */
function tape(first: number, latest: number): SnapshotLike[] {
  const weeks = ["2025-12-22", ...FILLERS, WEEK];
  return weeks.map((week, i) =>
    print(week, i === 0 ? first : i === weeks.length - 1 ? latest : 100),
  );
}

describe("buildSinceTrackingBriefForWeek", () => {
  it("pins the Nov 30 2026 issue to the live board and ignores a later print", () => {
    const cities = liveCities();
    const brief = buildSinceTrackingBriefForWeek(cities, `${WEEK}T00:00:00.000Z`);
    assert.ok(brief);
    assert.equal(brief.weekOf, WEEK);
    assert.equal(brief.beganWeek, "2025-12-22");
    assert.equal(brief.best[0].slug, "chicago-il");
    assert.equal(brief.best[0].name, "Chicago");
    assert.equal(brief.best[0].state, "IL");
    assert.equal(brief.best[0].changePct, 5.8);
    assert.equal(brief.worst?.[0].slug, "austin-tx");
    assert.equal(brief.worst?.[0].changePct, -30);
    assert.equal(formatSinceTrackingBrief(brief), NOV30_LINE);
    assert.deepEqual(citySlugs(sinceTrackingBriefTokens(brief)), [
      "chicago-il",
      "austin-tx",
    ]);
    assert.equal(NEWSLETTER_SINCE_TRACKING_HREF, "/rankings#since-tracking-began");

    const rows = buildSinceTrackingBoard(asBoard(cities), WEEK);
    assert.ok(rows);
    assert.equal(rows[0].rank, 1);
    assert.equal(rows[0].slug, brief.best[0].slug);
    assert.equal(rows[0].changePct, brief.best[0].changePct);
    assert.equal(rows.at(-1)?.rank, 10);
    assert.equal(rows.at(-1)?.slug, brief.worst?.[0].slug);
    assert.equal(rows.at(-1)?.changePct, brief.worst?.[0].changePct);

    const open = buildSinceTrackingBoard(asBoard(cities));
    assert.equal(open?.[0].slug, "austin-tx");
    assert.equal(open?.at(-1)?.slug, "chicago-il");
    assert.notEqual(open?.[0].slug, brief.best[0].slug);
    const decoyWeek = buildSinceTrackingBriefForWeek(cities, DECOY_WEEK);
    assert.equal(decoyWeek?.best[0].slug, "austin-tx");
    assert.equal(decoyWeek?.worst?.[0].slug, "chicago-il");
  });

  it("pins an earlier issue to that week when a later print would change it", () => {
    const cities = liveCities();
    const brief = buildSinceTrackingBriefForWeek(cities, PRIOR);
    assert.ok(brief);
    assert.equal(brief.weekOf, PRIOR);
    assert.equal(brief.best[0].slug, "boston-ma");
    assert.equal(brief.best[0].name, "Boston");
    assert.equal(brief.best[0].changePct, 10.1);
    assert.equal(brief.worst?.[0].slug, "nashville-tn");
    assert.equal(brief.worst?.[0].name, "Nashville");
    assert.equal(brief.worst?.[0].changePct, -29.8);
    assert.equal(formatSinceTrackingBrief(brief), NOV23_LINE);
    assert.deepEqual(citySlugs(sinceTrackingBriefTokens(brief)), [
      "boston-ma",
      "nashville-tn",
    ]);

    const rows = buildSinceTrackingBoard(asBoard(cities), PRIOR);
    assert.equal(rows?.[0].slug, brief.best[0].slug);
    assert.equal(rows?.[0].changePct, brief.best[0].changePct);
    assert.equal(rows?.at(-1)?.slug, brief.worst?.[0].slug);

    const leaked = buildSinceTrackingBoard(asBoard(cities), WEEK);
    assert.equal(leaked?.[0].slug, "chicago-il");
    assert.notEqual(leaked?.[0].slug, brief.best[0].slug);
    assert.notEqual(leaked?.at(-1)?.slug, brief.worst?.[0].slug);
  });

  it("omits a short tape and the first print week", () => {
    const chicago = weekly([10, 10, 10, 10, 10, 10, 10, 20]);
    const austin = weekly([10, 10, 10, 10, 10, 10, 10, 5]);
    const cities = [
      weekCity("chicago-il", "Chicago", chicago, "IL"),
      weekCity("austin-tx", "Austin", austin, "TX"),
    ];
    const seventh = addDays("2025-12-22", 6 * 7);
    const eighth = addDays("2025-12-22", 7 * 7);
    assert.equal(seventh, "2026-02-02");
    assert.equal(eighth, "2026-02-09");
    assert.equal(buildSinceTrackingBriefForWeek(cities, seventh), null);
    assert.equal(
      buildSinceTrackingBriefForWeek(
        [
          weekCity("chicago-il", "Chicago", chicago.slice(0, 7)),
          weekCity("austin-tx", "Austin", austin.slice(0, 7)),
        ],
        eighth,
      ),
      null,
    );

    const qualified = buildSinceTrackingBriefForWeek(cities, eighth);
    assert.ok(qualified);
    assert.equal(
      formatSinceTrackingBrief(qualified),
      "Since tracking began (Dec 22, 2025): best Chicago +100.0%, worst Austin -50.0%.",
    );

    const sameWeek = [10, 11, 12, 13, 14, 15, 16, 17].map((bpi) =>
      print("2025-12-22", bpi),
    );
    assert.ok(
      buildSinceTrackingBoard([
        { slug: "chicago-il", name: "Chicago", history: sameWeek },
      ]),
    );
    assert.equal(
      buildSinceTrackingBriefForWeek(
        [weekCity("chicago-il", "Chicago", sameWeek)],
        "2025-12-22",
      ),
      null,
    );
    assert.equal(
      buildSinceTrackingBriefForWeek(
        [weekCity("chicago-il", "Chicago", sameWeek)],
        "2025-12-22T00:00:00.000Z",
      ),
      null,
    );
    assert.equal(buildSinceTrackingBriefForWeek([], WEEK), null);
    assert.equal(buildSinceTrackingBriefForWeek(cities, "not-a-week"), null);
    assert.equal(buildSinceTrackingBriefForWeek(cities, ""), null);
    assert.equal(
      buildSinceTrackingBriefForWeek(
        [weekCity("chicago-il", "Chicago", null), weekCity("austin-tx", "Austin", [])],
        WEEK,
      ),
      null,
    );
  });

  it("names every tied city in board order and does not repeat a board-wide tie", () => {
    const split = buildSinceTrackingBriefForWeek(
      [
        weekCity("chicago-il", "Chicago", tape(10, 11)),
        weekCity("seattle-wa", "Seattle", tape(10, 8)),
        weekCity("austin-tx", "Austin", tape(10, 11)),
        weekCity("boston-ma", "Boston", tape(10, 8)),
      ],
      WEEK,
    );
    assert.ok(split);
    assert.deepEqual(
      split.best.map((city) => city.slug),
      ["austin-tx", "chicago-il"],
    );
    assert.deepEqual(
      split.worst?.map((city) => city.slug),
      ["boston-ma", "seattle-wa"],
    );
    assert.equal(
      formatSinceTrackingBrief(split),
      "Since tracking began (Dec 22, 2025): best Austin and Chicago, tied at +10.0%, worst Boston and Seattle, tied at -20.0%.",
    );
    assert.deepEqual(citySlugs(sinceTrackingBriefTokens(split)), [
      "austin-tx",
      "chicago-il",
      "boston-ma",
      "seattle-wa",
    ]);

    const three = buildSinceTrackingBriefForWeek(
      [
        weekCity("zed-tx", "Zed", tape(10, 11)),
        weekCity("denver-co", "Denver", tape(10, 11)),
        weekCity("austin-tx", "Austin", tape(10, 11)),
        weekCity("seattle-wa", "Seattle", tape(10, 8)),
      ],
      WEEK,
    );
    assert.ok(three);
    assert.deepEqual(
      three.best.map((city) => city.slug),
      ["austin-tx", "denver-co", "zed-tx"],
    );
    assert.equal(
      formatSinceTrackingBrief(three),
      "Since tracking began (Dec 22, 2025): best Austin, Denver, and Zed, tied at +10.0%, worst Seattle -20.0%.",
    );

    const slugTie = buildSinceTrackingBriefForWeek(
      [
        weekCity("austin-tx", "Austin", tape(10, 11)),
        weekCity("austin-2", "Austin", tape(10, 11)),
        weekCity("seattle-wa", "Seattle", tape(10, 8)),
      ],
      WEEK,
    );
    assert.ok(slugTie);
    assert.deepEqual(
      slugTie.best.map((city) => city.slug),
      ["austin-2", "austin-tx"],
    );
    assert.equal(
      formatSinceTrackingBrief(slugTie),
      "Since tracking began (Dec 22, 2025): best Austin and Austin, tied at +10.0%, worst Seattle -20.0%.",
    );

    const flat = buildSinceTrackingBriefForWeek(
      [
        weekCity("denver-co", "Denver", tape(10, 11)),
        weekCity("austin-tx", "Austin", tape(10, 11)),
      ],
      WEEK,
    );
    assert.ok(flat);
    assert.equal(flat.worst, null);
    assert.deepEqual(
      flat.best.map((city) => city.slug),
      ["austin-tx", "denver-co"],
    );
    assert.equal(
      formatSinceTrackingBrief(flat),
      "Since tracking began (Dec 22, 2025): Austin and Denver, tied at +10.0%.",
    );

    const solo = buildSinceTrackingBriefForWeek(
      [weekCity("chicago-il", "Chicago", tape(14.54, 15.38), "IL")],
      WEEK,
    );
    assert.ok(solo);
    assert.equal(solo.worst, null);
    assert.equal(
      formatSinceTrackingBrief(solo),
      "Since tracking began (Dec 22, 2025): Chicago +5.8%.",
    );
    assert.deepEqual(citySlugs(sinceTrackingBriefTokens(solo)), ["chicago-il"]);
  });
});

import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";
import type { SnapshotLike } from "./city-readout.ts";
import type { MomentumToken, MomentumWeekCity } from "./newsletter-momentum.ts";

register(new URL("./ts-resolve-hook.mjs", import.meta.url));

const {
  buildMomentumBriefForWeek,
  formatMomentumBrief,
  momentumBriefTokens,
  NEWSLETTER_MOMENTUM_HREF,
} = await import("./newsletter-momentum.ts");
const { buildMomentumBoard, formatMomentumGap } = await import("./momentum-board.ts");

const WEEK = "2026-11-23";
const PRIOR = "2026-11-16";
const LATER = "2026-11-30";

/**
 * Tracked prints from https://burgerprice.com/data/bpi.json.
 * Oct 26 was not collected, so the Nov 16 window reaches back to Oct 19.
 * Scores are inputs only. Gap and streak come from the shared helpers.
 */
const LIVE: {
  slug: string;
  name: string;
  state: string;
  scores: number[];
}[] = [
  { slug: "austin-tx", name: "Austin", state: "TX", scores: [13.51, 11, 10.51, 11.46, 11.62] },
  { slug: "boston-ma", name: "Boston", state: "MA", scores: [15.42, 16.46, 15.2, 16.16, 18.36] },
  { slug: "chicago-il", name: "Chicago", state: "IL", scores: [13.71, 13.48, 13.28, 14.21, 13.68] },
  { slug: "los-angeles-ca", name: "Los Angeles", state: "CA", scores: [16.73, 15.65, 16.22, 14.99, 15.5] },
  { slug: "nashville-tn", name: "Nashville", state: "TN", scores: [12.68, 11.24, 11.31, 12.46, 11.09] },
  { slug: "new-orleans-la", name: "New Orleans", state: "LA", scores: [13.13, 12.55, 13.44, 12.75, 12.55] },
  { slug: "new-york-ny", name: "New York", state: "NY", scores: [20.12, 19.59, 21.32, 19.81, 21.84] },
  { slug: "portland-or", name: "Portland", state: "OR", scores: [13.54, 10.77, 13.3, 14.58, 12.66] },
  { slug: "san-francisco-ca", name: "San Francisco", state: "CA", scores: [17.81, 16.64, 16.77, 18.65, 16.86] },
  { slug: "seattle-wa", name: "Seattle", state: "WA", scores: [14.71, 14.69, 16.11, 14.98, 14.41] },
];

const LIVE_WEEKS = ["2026-10-19", "2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"];

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function weekly(scores: number[], start = "2026-11-02"): SnapshotLike[] {
  return scores.map((bpi, i) => ({
    week_of: addDays(start, i * 7),
    bpi_score: bpi,
    change_pct: null,
  }));
}

function weekCity(
  slug: string,
  name: string,
  history: SnapshotLike[] | null,
  state = "XX",
): MomentumWeekCity {
  return { city: { slug, name, state }, history };
}

function citySlugs(tokens: readonly MomentumToken[]): string[] {
  return tokens.flatMap((token) => (token.type === "city" ? [token.slug] : []));
}

/** Live tape plus a later week that would crown Seattle if the cutoff leaked. */
function liveCities(): MomentumWeekCity[] {
  return LIVE.map((city) => ({
    city: { slug: city.slug, name: city.name, state: city.state },
    history: [
      ...city.scores.map((bpi_score, i) => ({
        week_of: i === city.scores.length - 1 ? `${LIVE_WEEKS[i]}T00:00:00.000Z` : LIVE_WEEKS[i],
        bpi_score,
        change_pct: null,
      })),
      {
        week_of: LATER,
        bpi_score: city.slug === "seattle-wa" ? 30 : city.slug === "boston-ma" ? 10 : city.scores.at(-1)!,
        change_pct: null,
      },
    ],
  }));
}

describe("buildMomentumBriefForWeek", () => {
  it("matches the Nov 23 2026 board: Boston hottest, Seattle coldest", () => {
    const cities = liveCities();
    const brief = buildMomentumBriefForWeek(cities, `${WEEK}T00:00:00.000Z`);
    assert.ok(brief);
    assert.equal(brief.weekOf, WEEK);
    assert.deepEqual(
      brief.hottest.map((city) => city.slug),
      ["boston-ma"],
    );
    assert.equal(brief.hottest[0].gap, 1.81);
    assert.equal(formatMomentumGap(brief.hottest[0].gap), "+$1.81");
    assert.equal(brief.hottest[0].streak, "Up 2 straight prints");
    assert.equal(brief.hottest[0].streakDirection, "up");
    assert.equal(brief.hottest[0].streakLength, 2);
    assert.deepEqual(
      brief.coldest?.map((city) => city.slug),
      ["seattle-wa"],
    );
    assert.equal(brief.coldest?.[0].gap, -0.64);
    assert.equal(formatMomentumGap(brief.coldest![0].gap), "-$0.64");
    assert.equal(brief.coldest?.[0].streak, "Down 2 straight prints");
    assert.equal(brief.coldest?.[0].streakLength, 2);

    const board = buildMomentumBoard(
      cities.map((entry) => ({
        slug: entry.city.slug,
        name: entry.city.name,
        state: entry.city.state,
        history: entry.history,
      })),
      WEEK,
    );
    assert.equal(board?.[0].slug, "boston-ma");
    assert.equal(board?.[0].gap, brief.hottest[0].gap);
    assert.equal(board?.at(-1)?.slug, "seattle-wa");
    assert.equal(board?.at(-1)?.gap, brief.coldest?.[0].gap);

    assert.equal(
      formatMomentumBrief(brief),
      "Momentum: hottest Boston, +$1.81 vs its 4-week average (up 2 straight prints); coldest Seattle, -$0.64 (down 2).",
    );
    assert.deepEqual(citySlugs(momentumBriefTokens(brief)), ["boston-ma", "seattle-wa"]);
    assert.equal(NEWSLETTER_MOMENTUM_HREF, "/rankings#momentum");
  });

  it("uses the edition week, not a later print", () => {
    const cities = liveCities();
    const brief = buildMomentumBriefForWeek(cities, PRIOR);
    assert.ok(brief);
    assert.equal(brief.weekOf, PRIOR);
    assert.equal(brief.hottest[0].slug, "portland-or");
    assert.equal(brief.hottest[0].name, "Portland");
    assert.equal(brief.hottest[0].gap, 1.53);
    assert.equal(brief.hottest[0].streak, "Up 2 straight prints");
    assert.equal(brief.coldest?.[0].slug, "los-angeles-ca");
    assert.equal(brief.coldest?.[0].gap, -0.91);
    assert.equal(brief.coldest?.[0].streak, "Down 1 straight print");
    assert.equal(
      formatMomentumBrief(brief),
      "Momentum: hottest Portland, +$1.53 vs its 4-week average (up 2 straight prints); coldest Los Angeles, -$0.91 (down 1).",
    );

    const leaked = buildMomentumBoard(
      cities.map((entry) => ({
        slug: entry.city.slug,
        name: entry.city.name,
        history: entry.history,
      })),
    );
    assert.equal(leaked?.[0].slug, "seattle-wa");
    assert.notEqual(leaked?.[0].slug, "boston-ma");
    const decoyWeek = buildMomentumBriefForWeek(cities, LATER);
    assert.equal(decoyWeek?.hottest[0].slug, "seattle-wa");
  });

  it("omits the line when no city has four tracked prints", () => {
    const short = [
      weekCity("boston-ma", "Boston", weekly([16.46, 15.2, 16.16])),
      weekCity("seattle-wa", "Seattle", weekly([16.11, 14.98, 14.41])),
      weekCity("austin-tx", "Austin", weekly([11.62])),
    ];
    assert.equal(buildMomentumBriefForWeek(short, "2026-11-16"), null);
    assert.equal(buildMomentumBriefForWeek(short, "2026-11-02"), null);
    assert.equal(buildMomentumBriefForWeek([], WEEK), null);
    assert.equal(buildMomentumBriefForWeek(short, "not-a-week"), null);
    assert.equal(buildMomentumBriefForWeek(short, ""), null);
    assert.equal(
      buildMomentumBriefForWeek(
        [weekCity("boston-ma", "Boston", null), weekCity("seattle-wa", "Seattle", [])],
        WEEK,
      ),
      null,
    );
  });

  it("names the only city that has a 4-week average", () => {
    const brief = buildMomentumBriefForWeek(
      [
        weekCity("austin-tx", "Austin", weekly([10, 11, 12, 14])),
        weekCity("seattle-wa", "Seattle", weekly([16, 15, 14])),
      ],
      "2026-11-23",
    );
    assert.ok(brief);
    assert.equal(brief.coldest, null);
    assert.deepEqual(
      brief.hottest.map((city) => city.slug),
      ["austin-tx"],
    );
    assert.equal(brief.hottest[0].gap, 2.25);
    assert.equal(
      formatMomentumBrief(brief),
      "Momentum: Austin, +$2.25 vs its 4-week average (up 3 straight prints).",
    );
    assert.deepEqual(citySlugs(momentumBriefTokens(brief)), ["austin-tx"]);
  });

  it("drops the streak parenthetical when a tie does not share one", () => {
    const brief = buildMomentumBriefForWeek(
      [
        weekCity("boston-ma", "Boston", weekly([11, 10, 12, 13])),
        weekCity("austin-tx", "Austin", weekly([10, 11, 12, 13])),
        weekCity("seattle-wa", "Seattle", weekly([14, 13, 12, 11])),
      ],
      "2026-11-23",
    );
    assert.ok(brief);
    assert.deepEqual(
      brief.hottest.map((city) => city.slug),
      ["austin-tx", "boston-ma"],
    );
    assert.equal(brief.hottest[0].gap, 1.5);
    assert.equal(brief.hottest[0].streak, "Up 3 straight prints");
    assert.equal(brief.hottest[1].streak, "Up 2 straight prints");
    assert.equal(
      formatMomentumBrief(brief),
      "Momentum: hottest Austin and Boston, tied at +$1.50 vs the 4-week average; coldest Seattle, -$1.50 (down 3).",
    );
  });

  it("keeps one streak when every tied city shares it", () => {
    const brief = buildMomentumBriefForWeek(
      [
        weekCity("denver-co", "Denver", weekly([10, 11, 12, 13]), "CO"),
        weekCity("austin-tx", "Austin", weekly([10, 11, 12, 13]), "TX"),
        weekCity("seattle-wa", "Seattle", weekly([13, 12, 11, 10]), "WA"),
      ],
      "2026-11-23",
    );
    assert.ok(brief);
    assert.deepEqual(
      brief.hottest.map((city) => city.slug),
      ["austin-tx", "denver-co"],
    );
    assert.equal(
      formatMomentumBrief(brief),
      "Momentum: hottest Austin and Denver, tied at +$1.50 vs the 4-week average (up 3 straight prints); coldest Seattle, -$1.50 (down 3).",
    );
    assert.deepEqual(citySlugs(momentumBriefTokens(brief)), [
      "austin-tx",
      "denver-co",
      "seattle-wa",
    ]);
  });

  it("lists a three-city tie in name order and does not repeat it as coldest", () => {
    const brief = buildMomentumBriefForWeek(
      [
        weekCity("chicago-il", "Chicago", weekly([10, 11, 12, 13])),
        weekCity("austin-tx", "Austin", weekly([10, 11, 12, 13])),
        weekCity("boston-ma", "Boston", weekly([10, 11, 12, 13])),
      ],
      "2026-11-23",
    );
    assert.ok(brief);
    assert.equal(brief.coldest, null);
    assert.deepEqual(
      brief.hottest.map((city) => city.slug),
      ["austin-tx", "boston-ma", "chicago-il"],
    );
    assert.equal(
      formatMomentumBrief(brief),
      "Momentum: Austin, Boston, and Chicago, tied at +$1.50 vs the 4-week average (up 3 straight prints).",
    );
  });

  it("ties the coldest cities and skips a streak they do not share", () => {
    const brief = buildMomentumBriefForWeek(
      [
        weekCity("boston-ma", "Boston", weekly([10, 11, 12, 13])),
        weekCity("portland-or", "Portland", weekly([14, 13, 12, 11])),
        weekCity("seattle-wa", "Seattle", weekly([13, 14, 12, 11])),
      ],
      "2026-11-23",
    );
    assert.ok(brief);
    assert.deepEqual(
      brief.coldest?.map((city) => city.slug),
      ["portland-or", "seattle-wa"],
    );
    assert.equal(brief.coldest?.[0].streak, "Down 3 straight prints");
    assert.equal(brief.coldest?.[1].streak, "Down 2 straight prints");
    assert.equal(
      formatMomentumBrief(brief),
      "Momentum: hottest Boston, +$1.50 vs its 4-week average (up 3 straight prints); coldest Portland and Seattle, tied at -$1.50.",
    );
  });

  it("says flat when the latest print matches the prior print", () => {
    const brief = buildMomentumBriefForWeek(
      [
        weekCity("boston-ma", "Boston", weekly([10, 11, 12, 13])),
        weekCity("seattle-wa", "Seattle", weekly([12, 11, 10, 10])),
      ],
      "2026-11-23",
    );
    assert.ok(brief);
    assert.equal(brief.coldest?.[0].streakDirection, "flat");
    assert.equal(
      formatMomentumBrief(brief),
      "Momentum: hottest Boston, +$1.50 vs its 4-week average (up 3 straight prints); coldest Seattle, -$0.75 (flat).",
    );
  });

  it("keeps the first slug and the later row on that week", () => {
    const brief = buildMomentumBriefForWeek(
      [
        {
          city: { slug: "boston-ma", name: "Boston", state: "MA" },
          history: [
            ...weekly([10, 11, 12]),
            { week_of: "2026-11-23", bpi_score: 10, change_pct: null },
            { week_of: "2026-11-23T08:00:00.000Z", bpi_score: 13, change_pct: null },
          ],
        },
        weekCity("boston-ma", "Decoy", weekly([1, 1, 1, 1])),
        weekCity("seattle-wa", "Seattle", weekly([14, 13, 12, 11])),
      ],
      WEEK,
    );
    assert.ok(brief);
    assert.equal(brief.hottest[0].name, "Boston");
    assert.equal(brief.hottest[0].state, "MA");
    assert.equal(brief.hottest[0].gap, 1.5);
    assert.equal(brief.coldest?.[0].slug, "seattle-wa");
  });
});

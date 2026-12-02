import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";
import {
  buildInceptionChange,
  buildInceptionReadout,
  formatInceptionDelta,
  formatInceptionPercent,
  rankInceptionChanges,
  type SnapshotLike,
} from "./city-readout.ts";
import type { SinceTrackingCity } from "./since-tracking-board.ts";

register(new URL("./ts-resolve-hook.mjs", import.meta.url));

const { buildFaqPageJsonLd } = await import("./json-ld.ts");
const {
  buildSinceTrackingBoard,
  buildSinceTrackingBoardFaq,
  buildSinceTrackingJoined,
  SINCE_TRACKING_HREF,
  SINCE_TRACKING_LINK_LABEL,
  SINCE_TRACKING_QUESTION,
} = await import("./since-tracking-board.ts");

function print(weekOf: string, bpi: number): SnapshotLike {
  return { week_of: weekOf, bpi_score: bpi, change_pct: null };
}

/** Rank gate is 8 prints. Pad the middle so first and latest stay put. */
function padRankable(prints: readonly SnapshotLike[]): SnapshotLike[] {
  const valid = prints.filter(
    (p) =>
      Number.isFinite(p.bpi_score) &&
      p.bpi_score > 0 &&
      /^\d{4}-\d{2}-\d{2}/.test(String(p.week_of)),
  );
  if (valid.length >= 8 || valid.length < 2) return [...prints];
  const sorted = [...valid].sort((a, b) =>
    String(a.week_of).localeCompare(String(b.week_of)),
  );
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const start = Date.parse(`${String(first.week_of).slice(0, 10)}T00:00:00Z`);
  const end = Date.parse(`${String(last.week_of).slice(0, 10)}T00:00:00Z`);
  const used = new Set(valid.map((p) => String(p.week_of).slice(0, 10)));
  const extras: SnapshotLike[] = [];
  const need = 8 - valid.length;
  for (let step = 1; extras.length < need && step < 500; step++) {
    const week = new Date(start + ((end - start) * step) / 500)
      .toISOString()
      .slice(0, 10);
    if (week <= String(first.week_of).slice(0, 10)) continue;
    if (week >= String(last.week_of).slice(0, 10)) continue;
    if (used.has(week)) continue;
    used.add(week);
    extras.push({
      week_of: week,
      bpi_score: (first.bpi_score + last.bpi_score) / 2,
      change_pct: null,
    });
  }
  return [...prints, ...extras];
}

function city(
  slug: string,
  name: string,
  prints: readonly SnapshotLike[] | null,
  state?: string,
): SinceTrackingCity {
  return {
    slug,
    name,
    state,
    history: prints ? padRankable(prints) : prints,
  };
}

function span(
  first: number,
  latest: number,
  name: string,
  slug: string,
  state: string,
): SinceTrackingCity {
  return city(
    slug,
    name,
    [
      print("2025-12-22", first),
      print("2026-06-01", (first + latest) / 2),
      print("2026-11-30", latest),
    ],
    state,
  );
}

/**
 * First print (week of 2025-12-22) and latest print (week of 2026-11-30)
 * from https://burgerprice.com/data/bpi.json. A middle print is included so
 * the rank is proven to ignore everything between the city's own ends.
 */
const LIVE: SinceTrackingCity[] = [
  span(14.87, 10.41, "Austin", "austin-tx", "TX"),
  span(16.68, 16.14, "Boston", "boston-ma", "MA"),
  span(14.54, 15.38, "Chicago", "chicago-il", "IL"),
  span(16.1, 15.16, "Los Angeles", "los-angeles-ca", "CA"),
  span(15.79, 11.26, "Nashville", "nashville-tn", "TN"),
  span(13.39, 13.56, "New Orleans", "new-orleans-la", "LA"),
  span(21.21, 19.93, "New York", "new-york-ny", "NY"),
  span(12.85, 10.71, "Portland", "portland-or", "OR"),
  span(16.72, 16.12, "San Francisco", "san-francisco-ca", "CA"),
  span(17.92, 15.3, "Seattle", "seattle-wa", "WA"),
];

const LIVE_FAQ =
  "Biggest gain, Chicago: $14.54 → $15.38 since the week of Dec 22, 2025 (+$0.84, +5.8%). Biggest drop, Austin: $14.87 → $10.41 since the week of Dec 22, 2025 (-$4.46, -30.0%). The tape is on Since Tracking Began.";

describe("buildSinceTrackingBoard", () => {
  it("ranks the live tape by percent change and matches the city-page board", () => {
    const rows = buildSinceTrackingBoard(LIVE);
    const ranked = rankInceptionChanges(LIVE);
    assert.ok(rows);
    assert.deepEqual(
      rows.map((row) => [row.rank, row.slug, row.changePct, row.delta]),
      ranked.map((row) => [row.rank, row.slug, row.changePct, row.delta]),
    );
    assert.deepEqual(
      rows.map((row) => [row.rank, row.name, formatInceptionPercent(row.changePct)]),
      [
        [1, "Chicago", "+5.8%"],
        [2, "New Orleans", "+1.3%"],
        [3, "Boston", "-3.2%"],
        [4, "San Francisco", "-3.6%"],
        [5, "Los Angeles", "-5.8%"],
        [6, "New York", "-6.0%"],
        [7, "Seattle", "-14.6%"],
        [8, "Portland", "-16.7%"],
        [9, "Nashville", "-28.7%"],
        [10, "Austin", "-30.0%"],
      ],
    );

    const chicago = rows[0];
    assert.equal(chicago.slug, "chicago-il");
    assert.equal(chicago.state, "IL");
    assert.equal(chicago.first.weekOf, "2025-12-22");
    assert.equal(chicago.first.bpi, 14.54);
    assert.equal(chicago.latest.weekOf, "2026-11-30");
    assert.equal(chicago.latest.bpi, 15.38);
    assert.equal(chicago.delta, 0.84);
    assert.equal(formatInceptionDelta(chicago.delta), "+$0.84");
    assert.equal(chicago.changePct, 5.8);
    assert.equal(chicago.total, 10);

    const orleans = rows[1];
    assert.equal(orleans.changePct, 1.3);
    assert.equal(orleans.delta, 0.17);
    assert.equal(formatInceptionDelta(orleans.delta), "+$0.17");

    const boston = rows[2];
    assert.equal(boston.changePct, -3.2);
    assert.equal(boston.first.bpi, 16.68);
    assert.equal(boston.latest.bpi, 16.14);
    assert.equal(boston.delta, -0.54);

    const austin = rows[9];
    assert.equal(austin.rank, 10);
    assert.equal(austin.first.bpi, 14.87);
    assert.equal(austin.latest.bpi, 10.41);
    assert.equal(austin.delta, -4.46);
    assert.equal(formatInceptionDelta(austin.delta), "-$4.46");
    assert.equal(formatInceptionPercent(austin.changePct), "-30.0%");

    for (const row of rows) {
      const readout = buildInceptionReadout(LIVE, row.slug);
      const change = buildInceptionChange(
        LIVE.find((entry) => entry.slug === row.slug)?.history,
      );
      assert.ok(readout);
      assert.ok(change);
      assert.equal(row.rank, readout.rank);
      assert.equal(row.total, readout.total);
      assert.equal(row.changePct, readout.changePct);
      assert.equal(row.delta, readout.delta);
      assert.deepEqual(row.first, change.first);
      assert.deepEqual(row.latest, change.latest);
    }
  });

  it("omits a city with fewer than two prints and keeps the first slug", () => {
    const rows = buildSinceTrackingBoard([
      city("austin-tx", "Austin", [print("2025-12-22", 14.87)], "TX"),
      city("chicago-il", "Chicago", [
        print("2025-12-22", 14.54),
        print("2026-06-01", 15),
        print("2026-11-30", 15.38),
      ], "IL"),
      city("chicago-il", "Chicago", [
        print("2025-12-22", 1),
        print("2026-11-30", 9),
      ], "ZZ"),
      city("miami-fl", "Miami", null, "FL"),
      city("denver-co", "Denver", [
        print("2025-12-22", 10),
        print("2026-11-30", 0),
      ], "CO"),
      { slug: "", name: "Nope", history: [print("2025-12-22", 10), print("2026-11-30", 12)] },
    ]);
    assert.ok(rows);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].slug, "chicago-il");
    assert.equal(rows[0].state, "IL");
    assert.equal(rows[0].rank, 1);
    assert.equal(rows[0].total, 1);
    assert.equal(rows[0].changePct, 5.8);
    assert.equal(buildSinceTrackingBoard([]), null);
    assert.equal(
      buildSinceTrackingBoard([
        city("austin-tx", "Austin", [print("2025-12-22", 14.87)]),
      ]),
      null,
    );
  });

  it("breaks a percent tie by name, then slug", () => {
    const rows = buildSinceTrackingBoard([
      city("zed-tx", "Zed", [print("2025-12-22", 10), print("2026-11-30", 11)]),
      city("denver-co", "Denver", [print("2026-11-30", 11), print("2025-12-22", 10)]),
      city("austin-2", "Austin", [print("2025-12-22", 10), print("2026-11-30", 11)]),
    ]);
    assert.ok(rows);
    assert.deepEqual(
      rows.map((row) => [row.rank, row.slug]),
      [
        [1, "austin-2"],
        [2, "denver-co"],
        [3, "zed-tx"],
      ],
    );
    assert.equal(rows.every((row) => row.changePct === 10), true);
  });

  it("stops on an as-of week and leaves the open board on the latest print", () => {
    const decoy = LIVE.map((entry) => ({
      ...entry,
      history: [
        ...(entry.history ?? []),
        print(
          "2026-12-07T00:00:00.000Z",
          entry.slug === "austin-tx" ? 30 : entry.slug === "chicago-il" ? 5 : 15,
        ),
      ],
    }));
    const open = buildSinceTrackingBoard(decoy);
    const pinned = buildSinceTrackingBoard(decoy, "2026-11-30T00:00:00.000Z");
    const live = buildSinceTrackingBoard(LIVE);
    assert.ok(open);
    assert.ok(pinned);
    assert.ok(live);
    assert.equal(open[0].slug, "austin-tx");
    assert.equal(open.at(-1)?.slug, "chicago-il");
    assert.deepEqual(
      pinned.map((row) => [row.slug, row.changePct, row.rank]),
      live.map((row) => [row.slug, row.changePct, row.rank]),
    );
    assert.equal(pinned[0].changePct, 5.8);
    assert.equal(pinned.at(-1)?.changePct, -30);
    assert.equal(buildSinceTrackingBoard(decoy, "not-a-week"), null);
  });
});

describe("buildSinceTrackingBoardFaq", () => {
  it("names the live leader and laggard, and mirrors that sentence in FAQPage JSON-LD", () => {
    const faq = buildSinceTrackingBoardFaq(buildSinceTrackingBoard(LIVE));
    assert.ok(faq);
    assert.equal(faq.q, SINCE_TRACKING_QUESTION);
    assert.equal(
      faq.q,
      "Which cities' burger prices have changed most since tracking began?",
    );
    assert.equal(faq.a, LIVE_FAQ);
    assert.equal(faq.a.includes("!"), false);
    assert.equal(faq.href, SINCE_TRACKING_HREF);
    assert.equal(faq.href, "#since-tracking-began");
    assert.equal(faq.linkLabel, SINCE_TRACKING_LINK_LABEL);
    assert.equal(faq.a.includes(faq.linkLabel), true);

    const jsonLd = buildFaqPageJsonLd([faq]);
    const entities = jsonLd.mainEntity as {
      name: string;
      acceptedAnswer: { text: string };
    }[];
    assert.equal(entities.length, 1);
    assert.equal(entities[0].name, faq.q);
    assert.equal(entities[0].acceptedAnswer.text, faq.a);
    assert.match(entities[0].acceptedAnswer.text, /Chicago: \$14\.54 → \$15\.38/);
    assert.match(entities[0].acceptedAnswer.text, /\+5\.8%/);
    assert.match(entities[0].acceptedAnswer.text, /Austin: \$14\.87 → \$10\.41/);
    assert.match(entities[0].acceptedAnswer.text, /-30\.0%/);
  });

  it("uses each city's own first week when the opens differ", () => {
    const faq = buildSinceTrackingBoardFaq(
      buildSinceTrackingBoard([
        city("chicago-il", "Chicago", [
          print("2025-12-22", 14.54),
          print("2026-11-30", 15.38),
        ]),
        city("denver-co", "Denver", [
          print("2026-03-02", 10),
          print("2026-11-30", 12),
        ]),
      ]),
    );
    assert.ok(faq);
    assert.equal(
      faq.a,
      "Biggest gain, Denver: $10.00 → $12.00 since the week of Mar 2, 2026 (+$2.00, +20.0%). Smallest gain, Chicago: $14.54 → $15.38 since the week of Dec 22, 2025 (+$0.84, +5.8%). The tape is on Since Tracking Began.",
    );
  });

  it("calls a board of declines a smallest drop and a biggest drop", () => {
    const faq = buildSinceTrackingBoardFaq(
      buildSinceTrackingBoard([
        city("boston-ma", "Boston", [
          print("2025-12-22", 16.68),
          print("2026-11-30", 16.14),
        ]),
        city("austin-tx", "Austin", [
          print("2025-12-22", 14.87),
          print("2026-11-30", 10.41),
        ]),
      ]),
    );
    assert.ok(faq);
    assert.equal(
      faq.a,
      "Smallest drop, Boston: $16.68 → $16.14 since the week of Dec 22, 2025 (-$0.54, -3.2%). Biggest drop, Austin: $14.87 → $10.41 since the week of Dec 22, 2025 (-$4.46, -30.0%). The tape is on Since Tracking Began.",
    );
  });

  it("names every city tied for a pole, and a board-wide tie once", () => {
    const split = buildSinceTrackingBoardFaq(
      buildSinceTrackingBoard([
        city("chicago-il", "Chicago", [
          print("2025-12-22", 10),
          print("2026-11-30", 11),
        ]),
        city("austin-tx", "Austin", [
          print("2025-12-22", 10),
          print("2026-11-30", 11),
        ]),
        city("seattle-wa", "Seattle", [
          print("2025-12-22", 10),
          print("2026-11-30", 8),
        ]),
      ]),
    );
    assert.ok(split);
    assert.equal(
      split.a,
      "Biggest gains, tied. Austin: $10.00 → $11.00 since the week of Dec 22, 2025 (+$1.00, +10.0%). Chicago: $10.00 → $11.00 since the week of Dec 22, 2025 (+$1.00, +10.0%). Biggest drop, Seattle: $10.00 → $8.00 since the week of Dec 22, 2025 (-$2.00, -20.0%). The tape is on Since Tracking Began.",
    );

    const flat = buildSinceTrackingBoardFaq(
      buildSinceTrackingBoard([
        city("denver-co", "Denver", [
          print("2025-12-22", 10),
          print("2026-11-30", 11),
        ]),
        city("austin-tx", "Austin", [
          print("2025-12-22", 10),
          print("2026-11-30", 11),
        ]),
      ]),
    );
    assert.ok(flat);
    assert.equal(
      flat.a,
      "Every city on the board is tied. Austin: $10.00 → $11.00 since the week of Dec 22, 2025 (+$1.00, +10.0%). Denver: $10.00 → $11.00 since the week of Dec 22, 2025 (+$1.00, +10.0%). The tape is on Since Tracking Began.",
    );
  });

  it("names a lone city once and stays null when the board is hidden", () => {
    const solo = buildSinceTrackingBoardFaq(
      buildSinceTrackingBoard([
        city("chicago-il", "Chicago", [
          print("2025-12-22", 14.54),
          print("2026-11-30", 15.38),
        ]),
        city("austin-tx", "Austin", [print("2025-12-22", 14.87)]),
      ]),
    );
    assert.ok(solo);
    assert.equal(
      solo.a,
      "Only city on the board, Chicago: $14.54 → $15.38 since the week of Dec 22, 2025 (+$0.84, +5.8%). The tape is on Since Tracking Began.",
    );
    const jsonLd = buildFaqPageJsonLd([solo]);
    const entities = jsonLd.mainEntity as {
      acceptedAnswer: { text: string };
    }[];
    assert.equal(entities[0].acceptedAnswer.text, solo.a);

    assert.equal(buildSinceTrackingBoardFaq(null), null);
    assert.equal(buildSinceTrackingBoardFaq([]), null);
  });
});

describe("8-print rank gate and Joined list", () => {
  function weekly(count: number, bpi: number, start: string): SnapshotLike[] {
    const prints: SnapshotLike[] = [];
    let t = Date.parse(`${start}T00:00:00Z`);
    for (let i = 0; i < count; i++) {
      prints.push(print(new Date(t).toISOString().slice(0, 10), bpi));
      t += 7 * 24 * 60 * 60 * 1000;
    }
    return prints;
  }

  it("ranks cities with 8 prints and lists shorter tapes as Joined", () => {
    const austin = city(
      "austin-tx",
      "Austin",
      weekly(8, 10, "2025-12-22"),
      "TX",
    );
    const dallas: SinceTrackingCity = {
      slug: "dallas-tx",
      name: "Dallas",
      state: "TX",
      history: weekly(7, 12, "2026-12-14"),
    };
    const miami: SinceTrackingCity = {
      slug: "miami-fl",
      name: "Miami",
      state: "FL",
      history: weekly(1, 11, "2026-12-14"),
    };
    const empty: SinceTrackingCity = {
      slug: "phoenix-az",
      name: "Phoenix",
      state: "AZ",
      history: [],
    };
    const cities = [dallas, austin, miami, empty];

    const rows = buildSinceTrackingBoard(cities);
    assert.ok(rows);
    assert.deepEqual(
      rows.map((row) => row.slug),
      ["austin-tx"],
    );
    assert.equal(rows[0].total, 1);
    assert.equal(
      rows.some((row) => row.slug === "dallas-tx"),
      false,
    );

    const joined = buildSinceTrackingJoined(cities);
    assert.deepEqual(
      joined.map((row) => [row.slug, row.label]),
      [
        ["dallas-tx", "Joined Dec 14, 2026"],
        ["miami-fl", "Joined Dec 14, 2026"],
      ],
    );
    assert.equal(
      joined.some((row) => row.slug === "austin-tx" || row.slug === "phoenix-az"),
      false,
    );
  });
});

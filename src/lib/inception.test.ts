import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";
import {
  buildCityInceptionFaq,
  buildInceptionChange,
  buildInceptionReadout,
  formatInceptionDelta,
  formatInceptionPercent,
  INCEPTION_MIN_PRINTS,
  rankInceptionChanges,
  type InceptionCity,
  type SnapshotLike,
} from "./city-readout.ts";

register(new URL("./ts-resolve-hook.mjs", import.meta.url));

const { buildCityFaqItems, buildFaqPageJsonLd } = await import("./json-ld.ts");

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
  prints: readonly SnapshotLike[],
): InceptionCity {
  return { slug, name, history: padRankable(prints) };
}

function span(first: number, latest: number, name = "Austin", slug = "austin-tx"): InceptionCity {
  return city(slug, name, [
    print("2025-12-22", first),
    print("2026-06-01", (first + latest) / 2),
    print("2026-11-30", latest),
  ]);
}

/**
 * First print (week of 2025-12-22) and latest print (week of 2026-11-30)
 * from https://burgerprice.com/data/bpi.csv. A middle print is included so
 * the rank is proven to ignore everything between the city's own ends.
 */
const LIVE: InceptionCity[] = [
  span(14.87, 10.41, "Austin", "austin-tx"),
  span(16.68, 16.14, "Boston", "boston-ma"),
  span(14.54, 15.38, "Chicago", "chicago-il"),
  span(16.1, 15.16, "Los Angeles", "los-angeles-ca"),
  span(15.79, 11.26, "Nashville", "nashville-tn"),
  span(13.39, 13.56, "New Orleans", "new-orleans-la"),
  span(21.21, 19.93, "New York", "new-york-ny"),
  span(12.85, 10.71, "Portland", "portland-or"),
  span(16.72, 16.12, "San Francisco", "san-francisco-ca"),
  span(17.92, 15.3, "Seattle", "seattle-wa"),
];

const AUSTIN_SENTENCE =
  "Austin: $14.87 → $10.41 since the week of Dec 22, 2025 (-$4.46, -30.0%). #10 of 10 ranked; Chicago leads at +5.8%.";
const CHICAGO_SENTENCE =
  "Chicago: $14.54 → $15.38 since the week of Dec 22, 2025 (+$0.84, +5.8%). #1 of 10 ranked; New Orleans is next at +1.3%.";
const BOSTON_SENTENCE =
  "Boston: $16.68 → $16.14 since the week of Dec 22, 2025 (-$0.54, -3.2%). #3 of 10 ranked; Chicago leads at +5.8%.";

describe("formatInceptionDelta and formatInceptionPercent", () => {
  it("prints the sign, the cents, and a one-decimal percent", () => {
    assert.equal(formatInceptionDelta(0.84), "+$0.84");
    assert.equal(formatInceptionDelta(-4.46), "-$4.46");
    assert.equal(formatInceptionDelta(0), "$0.00");
    assert.equal(formatInceptionDelta(-0.004), "$0.00");
    assert.equal(formatInceptionDelta(0.005), "+$0.01");

    assert.equal(formatInceptionPercent(5.8), "+5.8%");
    assert.equal(formatInceptionPercent(-30), "-30.0%");
    assert.equal(formatInceptionPercent(0), "0.0%");
    assert.equal(formatInceptionPercent(1.25), "+1.3%");
    assert.equal(formatInceptionPercent(-1.25), "-1.2%");
  });
});

describe("buildInceptionChange", () => {
  it("uses the earliest and latest tracked prints and rounds from cents", () => {
    assert.equal(INCEPTION_MIN_PRINTS, 2);
    const change = buildInceptionChange([
      print("2026-11-30", 10.41),
      print("2026-01-05", 12),
      print("2025-12-22", 14.87),
      print("2026-03-02", 0),
      print("", 99),
      print("2026-04-06", Number.NaN),
    ]);
    assert.ok(change);
    assert.equal(change.first.bpi, 14.87);
    assert.equal(change.first.weekOf, "2025-12-22");
    assert.equal(change.latest.bpi, 10.41);
    assert.equal(change.latest.weekOf, "2026-11-30");
    const stamped = buildInceptionChange([
      print("2025-12-22T00:00:00.000Z", 14.54),
      print("2026-11-30T00:00:00.000Z", 15.38),
    ]);
    assert.equal(stamped?.first.weekOf, "2025-12-22");
    assert.equal(stamped?.latest.weekOf, "2026-11-30");
    assert.match(
      buildInceptionReadout(
        [city("chicago-il", "Chicago", [
          print("2025-12-22T00:00:00.000Z", 14.54),
          print("2026-11-30T00:00:00.000Z", 15.38),
        ])],
        "chicago-il",
      )?.sentence ?? "",
      /since the week of Dec 22, 2025/,
    );
    assert.equal(change.delta, -4.46);
    assert.equal(change.changePct, -30);
    assert.equal(formatInceptionDelta(change.delta), "-$4.46");
    assert.equal(formatInceptionPercent(change.changePct), "-30.0%");
  });

  it("returns null when fewer than two valid prints exist", () => {
    assert.equal(buildInceptionChange(null), null);
    assert.equal(buildInceptionChange(undefined), null);
    assert.equal(buildInceptionChange([]), null);
    assert.equal(buildInceptionChange([print("2025-12-22", 14.87)]), null);
    assert.equal(
      buildInceptionChange([
        print("2025-12-22", 14.87),
        print("2026-11-30", 0),
      ]),
      null,
    );
  });

  it("rounds a half-tenth of a percent toward +∞", () => {
    const up = buildInceptionChange([
      print("2025-12-22", 100),
      print("2026-11-30", 100.15),
    ]);
    assert.ok(up);
    assert.equal(up.delta, 0.15);
    assert.equal(up.changePct, 0.2);
    assert.equal(formatInceptionPercent(up.changePct), "+0.2%");

    const down = buildInceptionChange([
      print("2025-12-22", 100),
      print("2026-11-30", 99.85),
    ]);
    assert.ok(down);
    assert.equal(down.delta, -0.15);
    assert.equal(down.changePct, -0.1);
    assert.equal(formatInceptionPercent(down.changePct), "-0.1%");
  });

  it("formats a flat tape with an unsigned zero", () => {
    const flat = buildInceptionChange([
      print("2025-12-22", 10),
      print("2026-11-30", 10),
    ]);
    assert.ok(flat);
    assert.equal(flat.delta, 0);
    assert.equal(flat.changePct, 0);
    assert.equal(formatInceptionDelta(flat.delta), "$0.00");
    assert.equal(formatInceptionPercent(flat.changePct), "0.0%");
  });
});

describe("rankInceptionChanges", () => {
  it("ranks the live tape with the biggest gain first", () => {
    const ranked = rankInceptionChanges(LIVE);
    assert.deepEqual(
      ranked.map((row) => [row.rank, row.name, row.changePct, formatInceptionPercent(row.changePct)]),
      [
        [1, "Chicago", 5.8, "+5.8%"],
        [2, "New Orleans", 1.3, "+1.3%"],
        [3, "Boston", -3.2, "-3.2%"],
        [4, "San Francisco", -3.6, "-3.6%"],
        [5, "Los Angeles", -5.8, "-5.8%"],
        [6, "New York", -6, "-6.0%"],
        [7, "Seattle", -14.6, "-14.6%"],
        [8, "Portland", -16.7, "-16.7%"],
        [9, "Nashville", -28.7, "-28.7%"],
        [10, "Austin", -30, "-30.0%"],
      ],
    );
    assert.equal(ranked[0].delta, 0.84);
    assert.equal(formatInceptionDelta(ranked[0].delta), "+$0.84");
    assert.equal(ranked[2].first.bpi, 16.68);
    assert.equal(ranked[2].latest.bpi, 16.14);
    assert.equal(ranked[2].delta, -0.54);
    assert.equal(ranked[9].first.bpi, 14.87);
    assert.equal(ranked[9].latest.bpi, 10.41);
    assert.equal(ranked[9].delta, -4.46);
    assert.equal(ranked.every((row) => row.total === 10), true);
  });

  it("breaks a percent tie by name, then slug, and drops a one-print city", () => {
    const ranked = rankInceptionChanges([
      city("zed-tx", "Zed", [print("2025-12-22", 10), print("2026-11-30", 11)]),
      city("austin-tx", "Austin", [print("2025-12-22", 10)]),
      city("denver-co", "Denver", [print("2026-11-30", 11), print("2025-12-22", 10)]),
      city("austin-2", "Austin", [print("2025-12-22", 10), print("2026-11-30", 11)]),
      city("zed-tx", "Ignored", [print("2025-12-22", 1), print("2026-11-30", 9)]),
    ]);
    assert.deepEqual(
      ranked.map((row) => [row.rank, row.slug, row.total]),
      [
        [1, "austin-2", 3],
        [2, "denver-co", 3],
        [3, "zed-tx", 3],
      ],
    );
    assert.equal(ranked.every((row) => row.changePct === 10), true);
  });
});

describe("buildInceptionReadout", () => {
  it("prints the live Austin, Chicago, and Boston sentences", () => {
    assert.equal(buildInceptionReadout(LIVE, "austin-tx")?.sentence, AUSTIN_SENTENCE);
    assert.equal(buildInceptionReadout(LIVE, "chicago-il")?.sentence, CHICAGO_SENTENCE);
    assert.equal(buildInceptionReadout(LIVE, "boston-ma")?.sentence, BOSTON_SENTENCE);

    const austin = buildInceptionReadout(LIVE, "austin-tx");
    assert.ok(austin);
    assert.equal(austin.rank, 10);
    assert.equal(austin.total, 10);
    assert.equal(austin.leaderName, "Chicago");
    assert.equal(austin.leaderChangePct, 5.8);
    assert.equal(austin.nextName, null);

    const chicago = buildInceptionReadout(LIVE, "chicago-il");
    assert.ok(chicago);
    assert.equal(chicago.rank, 1);
    assert.equal(chicago.nextName, "New Orleans");
    assert.equal(chicago.nextChangePct, 1.3);
    assert.equal(chicago.sentence.includes("!"), false);
  });

  it("omits a city with one print and states a solo leader without a runner-up", () => {
    const cities = [
      city("austin-tx", "Austin", [print("2025-12-22", 14.87)]),
      city("chicago-il", "Chicago", [
        print("2025-12-22", 14.54),
        print("2026-11-30", 15.38),
      ]),
    ];
    assert.equal(buildInceptionReadout(cities, "austin-tx"), null);
    assert.equal(
      buildInceptionReadout(cities, "chicago-il")?.sentence,
      "Chicago: $14.54 → $15.38 since the week of Dec 22, 2025 (+$0.84, +5.8%). #1 of 1 ranked.",
    );
    assert.equal(buildInceptionReadout(cities, "missing"), null);
  });
});

describe("buildCityInceptionFaq", () => {
  const question = (name: string) =>
    `How much has ${name}'s Burger Price Index changed since tracking began?`;

  it("uses the same sentence as the readout", () => {
    const faq = buildCityInceptionFaq(LIVE, "austin-tx");
    assert.deepEqual(faq, { q: question("Austin"), a: AUSTIN_SENTENCE });
    assert.equal(buildCityInceptionFaq(LIVE, "chicago-il")?.a, CHICAGO_SENTENCE);
    assert.equal(buildCityInceptionFaq(LIVE, "boston-ma")?.a, BOSTON_SENTENCE);
    assert.equal(
      buildCityInceptionFaq(
        [city("austin-tx", "Austin", [print("2025-12-22", 14.87)])],
        "austin-tx",
      ),
      null,
    );
  });

  it("adds the question after momentum and mirrors it in FAQPage JSON-LD", () => {
    const history = [
      print("2025-12-22", 14.87),
      print("2026-11-02", 12),
      print("2026-11-09", 11),
      print("2026-11-16", 11.2),
      print("2026-11-30", 10.41),
    ];
    const inceptionCities = [
      city("austin-tx", "Austin", history),
      city("chicago-il", "Chicago", [
        print("2025-12-22", 14.54),
        print("2026-11-30", 15.38),
      ]),
    ];
    const items = buildCityFaqItems({
      name: "Austin",
      state: "TX",
      slug: "austin-tx",
      bpi: 10.41,
      changePct: -10.4,
      weekOf: "2026-11-30",
      rank: 10,
      totalCities: 10,
      nationalAvg: 14,
      cheapestRestaurant: "Low",
      cheapestPrice: 5.15,
      mostExpensiveRestaurant: "High",
      mostExpensivePrice: 19,
      sampleSize: 11,
      peerCities: [{ name: "Nashville", state: "TN", bpi: 11.26 }],
      history,
      purchasingPowerCities: [
        { slug: "austin-tx", name: "Austin", bpi: 10.41, weekOf: "2026-11-30" },
        { slug: "chicago-il", name: "Chicago", bpi: 15.38, weekOf: "2026-11-30" },
      ],
      inceptionCities,
    });
    const questions = items.map((item) => item.q);
    const momentum = questions.indexOf(
      "Is Austin's Burger Price Index trending up or down?",
    );
    const inception = questions.indexOf(question("Austin"));
    const power = questions.indexOf(
      "How many burgers can an hour of minimum wage buy in Austin?",
    );
    const read = questions.indexOf("How do I read Austin's BPI?");
    assert.ok(momentum >= 0);
    assert.equal(inception, momentum + 1);
    assert.equal(power, inception + 1);
    assert.equal(read, power + 1);
    assert.equal(
      items[inception].a,
      buildCityInceptionFaq(inceptionCities, "austin-tx")?.a,
    );
    assert.equal(
      items[inception].a,
      "Austin: $14.87 → $10.41 since the week of Dec 22, 2025 (-$4.46, -30.0%). #2 of 2 ranked; Chicago leads at +5.8%.",
    );

    const jsonLd = buildFaqPageJsonLd(items);
    const entities = jsonLd.mainEntity as {
      name: string;
      acceptedAnswer: { text: string };
    }[];
    assert.equal(entities[inception].name, question("Austin"));
    assert.equal(entities[inception].acceptedAnswer.text, items[inception].a);
  });

  it("drops the entry when the city has a single print", () => {
    const items = buildCityFaqItems({
      name: "Austin",
      state: "TX",
      slug: "austin-tx",
      bpi: 14.87,
      changePct: null,
      weekOf: "2025-12-22",
      rank: 1,
      totalCities: 1,
      nationalAvg: 14.87,
      cheapestRestaurant: null,
      cheapestPrice: null,
      mostExpensiveRestaurant: null,
      mostExpensivePrice: null,
      sampleSize: null,
      peerCities: [],
      history: [print("2025-12-22", 14.87)],
      inceptionCities: [city("austin-tx", "Austin", [print("2025-12-22", 14.87)])],
    });
    assert.equal(
      items.some((item) => item.q === question("Austin")),
      false,
    );
    assert.equal(
      items.some((item) => item.q === "How do I read Austin's BPI?"),
      true,
    );
  });
});

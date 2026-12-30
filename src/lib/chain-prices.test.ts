import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";

register(new URL("./ts-resolve-hook.mjs", import.meta.url));

const { chainBySlug } = await import("./chain-items.ts");
const {
  BOARD_MIN_SHARE,
  COLLECTION_START_WEEK,
  buildChainJsonLd,
  buildChainSummaries,
  buildChainSummary,
  buildPricesIndexJsonLd,
  chainAnswer, chainPairs, round2,
  chainDescription,
  chainFaqItems,
  chainRowLabel,
  chainTitle,
  formatChainLlmsLine,
  formatChange,
  formatWeek,
  joinCities,
  money,
  pricesIndexDescription,
  pricesIndexFaqItems,
  pricesIndexTitle,
} = await import("./chain-prices.ts");
const { weeklyPack } = await import("./weekly-pack.ts");
const { CITY_ROSTER } = await import("./city-roster.ts");
const { headerCities } = await import("./header-cities.ts");

const bigMac = chainBySlug("big-mac")!;
const shack = chainBySlug("shackburger")!;

type Week = Record<string, number | null>;

const NAMES: Record<string, [string, string]> = {
  "austin-tx": ["Austin", "TX"],
  "boston-ma": ["Boston", "MA"],
  "chicago-il": ["Chicago", "IL"],
  "dallas-tx": ["Dallas", "TX"],
  "seattle-wa": ["Seattle", "WA"],
  "nashville-tn": ["Nashville", "TN"],
  "portland-or": ["Portland", "OR"],
  "miami-fl": ["Miami", "FL"],
};

/** A city with a Big Mac price per week (null = printed without a Big Mac). */
function city(slug: string, weeks: Week, item = "Big Mac", restaurant = "McDonald's") {
  const [name, state] = NAMES[slug];
  return {
    city: { slug, name, state },
    history: Object.entries(weeks).map(([week_of, price]) => ({
      week_of,
      raw_prices: [
        { restaurant: "Local Place", burger: "House Burger", price: 14, source: "menu", category: "casual" as const },
        ...(price == null
          ? []
          : [{ restaurant, burger: item, price, source: "DoorDash", category: "fast_food" as const }]),
      ],
    })),
  };
}

const W1 = "2026-11-30";
const W2 = "2026-12-07";

describe("buildChainSummary: level, extremes, ties", () => {
  const cities = [
    city("austin-tx", { [W1]: 5.79, [W2]: 5.79 }),
    city("boston-ma", { [W1]: 5.89, [W2]: 5.99 }),
    city("chicago-il", { [W1]: 6.39, [W2]: 6.89 }),
    city("seattle-wa", { [W1]: 5.79, [W2]: 5.79 }),
  ];
  const s = buildChainSummary(bigMac, cities)!;

  it("averages the cities that priced the item this week", () => {
    assert.equal(s.weekOf, W2);
    assert.equal(s.cityCount, 4);
    assert.equal(s.average, 6.12);
    assert.equal(s.low, 5.79);
    assert.equal(s.high, 6.89);
  });

  it("sorts cheapest first and keeps every tied city", () => {
    assert.deepEqual(s.rows.map((r) => r.slug), ["austin-tx", "seattle-wa", "boston-ma", "chicago-il"]);
    assert.deepEqual(s.lowCities.map((r) => r.name), ["Austin", "Seattle"]);
    assert.deepEqual(s.highCities.map((r) => r.name), ["Chicago"]);
    assert.equal(s.spreadPct, 19);
  });

  it("measures the week-over-week move on the same cities, with a per-city move", () => {
    assert.equal(s.wow?.fromWeek, W1);
    assert.equal(s.wow?.cities, 4);
    assert.equal(s.wow?.fromAvg, 5.97);
    assert.equal(s.wow?.toAvg, 6.12);
    assert.equal(s.wow?.pct, 2.5);
    assert.equal(s.rows.find((r) => r.slug === "chicago-il")?.changePct, 7.8);
    assert.equal(s.rows.find((r) => r.slug === "austin-tx")?.changePct, 0);
    assert.equal(s.rows[0].source, "DoorDash");
  });
});

describe("buildChainSummary: board growth (10 to 20 cities)", () => {
  it("does not read a new city joining as a price move", () => {
    const old = [
      city("austin-tx", { [W1]: 5.79, [W2]: 5.79 }),
      city("boston-ma", { [W1]: 5.89, [W2]: 5.89 }),
      city("chicago-il", { [W1]: 5.99, [W2]: 5.99 }),
    ];
    // Dallas and Miami print for the first time in W2 at much higher prices.
    const grown = [
      ...old,
      city("dallas-tx", { [W2]: 7.99 }),
      city("miami-fl", { [W2]: 8.49 }),
    ];
    const s = buildChainSummary(bigMac, grown)!;
    assert.equal(s.cityCount, 5);
    assert.ok(s.average > 6.5, "the level includes the new cities");
    assert.equal(s.wow?.cities, 3);
    assert.equal(s.wow?.pct, 0, "the change ignores them");
    assert.ok(s.rows.some((r) => r.slug === "dallas-tx"));
    assert.equal(s.rows.find((r) => r.slug === "dallas-tx")?.changePct, null);
  });

  it("ignores cities with no print yet", () => {
    const s = buildChainSummary(bigMac, [
      city("austin-tx", { [W2]: 5.79 }),
      city("boston-ma", { [W2]: 5.89 }),
      city("chicago-il", { [W2]: 5.99 }),
      { city: { slug: "dallas-tx", name: "Dallas", state: "TX" }, history: [] },
    ])!;
    assert.equal(s.cityCount, 3);
    assert.equal(s.boardCount, 3);
  });
});

describe("buildChainSummary: eligibility", () => {
  it("returns null when fewer than three cities price the item", () => {
    const s = buildChainSummary(bigMac, [
      city("austin-tx", { [W2]: 5.79 }),
      city("boston-ma", { [W2]: 5.89 }),
      city("chicago-il", { [W2]: null }),
    ]);
    assert.equal(s, null);
  });

  it("returns null when the item never appears", () => {
    const s = buildChainSummary(shack, [
      city("austin-tx", { [W2]: 5.79 }),
      city("boston-ma", { [W2]: 5.89 }),
      city("chicago-il", { [W2]: 5.99 }),
    ]);
    assert.equal(s, null);
  });

  it("falls back to the last full week while the new print is only a few cities in", () => {
    const cities = [
      city("austin-tx", { [W1]: 5.79, [W2]: 5.79 }),
      city("boston-ma", { [W1]: 5.89, "2026-12-14": 5.89 }),
      city("chicago-il", { [W1]: 5.99, "2026-12-14": 5.99 }),
      city("dallas-tx", { [W1]: 6.09 }),
      city("seattle-wa", { [W1]: 6.19 }),
      city("miami-fl", { [W1]: 6.29 }),
    ];
    // W2 has 1 of 6 cities; 2026-12-14 has 2 of 6: both under half the board.
    assert.ok(BOARD_MIN_SHARE >= 0.5);
    const s = buildChainSummary(bigMac, cities)!;
    assert.equal(s.weekOf, W1);
    assert.equal(s.cityCount, 6);
  });

  it("leaves week-over-week empty when the previous print is more than two weeks back", () => {
    const s = buildChainSummary(bigMac, [
      city("austin-tx", { "2026-11-16": 5.79, [W2]: 5.89 }),
      city("boston-ma", { "2026-11-16": 5.89, [W2]: 5.99 }),
      city("chicago-il", { "2026-11-16": 5.99, [W2]: 6.09 }),
    ])!;
    assert.equal(s.wow, null);
  });
});

describe("buildChainSummary: four-week change and trend", () => {
  const weeks = ["2026-09-07", "2026-09-14", "2026-09-21", "2026-11-09", "2026-11-30", W2];
  const mk = (slug: string, base: number) =>
    city(slug, Object.fromEntries(weeks.map((w, i) => [w, Math.round((base + i * 0.1) * 100) / 100])));
  const cities = [mk("austin-tx", 5.5), mk("boston-ma", 5.6), mk("chicago-il", 5.7)];
  const s = buildChainSummary(bigMac, cities)!;

  it("compares against the print exactly four weeks earlier", () => {
    assert.equal(s.fourWeek?.fromWeek, "2026-11-09");
    assert.equal(s.fourWeek?.cities, 3);
  });

  it("starts the trend at the first automated week and keeps the city count", () => {
    assert.equal(s.trend[0].week, COLLECTION_START_WEEK);
    assert.ok(!s.trend.some((p) => p.week < COLLECTION_START_WEEK));
    assert.equal(s.trend[s.trend.length - 1].week, W2);
    assert.equal(s.trend[s.trend.length - 1].cities, 3);
    assert.equal(s.trend[s.trend.length - 1].avg, s.average);
  });

  it("skips thin trend weeks but always keeps the current week", () => {
    const octo = { "2026-10-12": 5.5, "2026-10-19": 5.5 };
    const none = { "2026-10-12": null, "2026-10-19": null };
    const thin = [
      city("austin-tx", { ...octo, [W2]: 5.5 }),
      city("boston-ma", { ...octo, [W2]: 5.6 }),
      city("chicago-il", { ...octo, [W2]: 5.7 }),
      city("seattle-wa", { ...none, [W2]: 5.8 }),
      city("nashville-tn", { ...none, [W2]: 5.9 }),
    ];
    // 3 of 5 original cities priced it in October (60%): kept.
    const t = buildChainSummary(bigMac, thin)!;
    assert.deepEqual(t.trend.map((p) => p.cities), [3, 3, 5]);
    // 3 of 6 (50%): October is dropped. The current week stays.
    const u = buildChainSummary(bigMac, [...thin, city("portland-or", { ...none, [W2]: 6 })])!;
    assert.deepEqual(u.trend.map((p) => p.week), [W2]);
  });

  it("keeps new cities out of the trend line but not out of the headline level", () => {
    const old = [
      city("austin-tx", { [W1]: 5.5, [W2]: 5.5 }),
      city("boston-ma", { [W1]: 5.6, [W2]: 5.6 }),
      city("chicago-il", { [W1]: 5.7, [W2]: 5.7 }),
    ];
    const grown = [...old, city("dallas-tx", { [W2]: 8.5 }), city("miami-fl", { [W2]: 9.5 })];
    const s = buildChainSummary(bigMac, grown)!;
    assert.equal(s.cityCount, 5);
    assert.equal(s.trendBasketSize, 3);
    assert.equal(s.average, 6.96);
    const last = s.trend[s.trend.length - 1];
    assert.equal(last.avg, 5.6, "the trend stays on the original cities");
    assert.equal(last.cities, 3);
    assert.equal(s.trend[s.trend.length - 2].avg, 5.6);
  });
});

describe("copy", () => {
  const s = buildChainSummary(bigMac, [
    city("austin-tx", { [W1]: 5.79, [W2]: 5.79 }),
    city("boston-ma", { [W1]: 5.89, [W2]: 5.89 }),
    city("chicago-il", { [W1]: 6.79, [W2]: 6.89 }),
  ])!;

  it("builds the title from live data", () => {
    assert.equal(
      chainTitle(s),
      "Big Mac Price by City (Week of Dec 7, 2026): $5.79–$6.89 | Burger Price Index",
    );
  });

  it("builds the meta description with average, cheapest and priciest", () => {
    const d = chainDescription(s);
    assert.match(d, /estimated average Big Mac price is \$6\.19 across 3 US cities/);
    assert.match(d, /Cheapest: Austin at \$5\.79\./);
    assert.match(d, /Priciest: Chicago at \$6\.89\./);
    assert.ok(d.length <= 200, `description is ${d.length} chars`);
  });

  it("answers in one sentence block and collapses a flat range", () => {
    assert.match(chainAnswer(s), /gap between the cheapest and priciest city/);
    const flat = buildChainSummary(bigMac, [
      city("austin-tx", { [W2]: 5.99 }),
      city("boston-ma", { [W2]: 5.99 }),
      city("chicago-il", { [W2]: 5.99 }),
    ])!;
    assert.match(chainTitle(flat), /: \$5\.99 \|/);
    assert.match(chainAnswer(flat), /Every city prints the same price/);
    assert.equal(chainRowLabel(flat), "Every city at $5.99");
  });

  it("formats weeks, money, changes and city lists", () => {
    assert.equal(formatWeek("2026-12-07"), "Dec 7, 2026");
    assert.equal(money(6), "$6.00");
    assert.equal(formatChange(1.24), "+1.2%");
    assert.equal(formatChange(-0.5), "-0.5%");
    assert.equal(formatChange(0), "flat");
    assert.equal(formatChange(null), "n/a");
    assert.equal(joinCities([{ name: "A" }]), "A");
    assert.equal(joinCities([{ name: "A" }, { name: "B" }]), "A and B");
    assert.equal(joinCities([{ name: "A" }, { name: "B" }, { name: "C" }]), "A and 2 more");
    assert.equal(joinCities([{ name: "A" }, { name: "B" }, { name: "C" }], 3), "A, B and C");
  });

  it("writes one llms.txt bullet per chain", () => {
    const line = formatChainLlmsLine(s, "https://burgerprice.com");
    assert.match(line, /^- \[Big Mac price by city\]\(https:\/\/burgerprice\.com\/prices\/big-mac\): average \$6\.19 across 3 cities/);
    assert.match(line, /cheapest Austin \$5\.79, priciest Chicago \$6\.89/);
  });
});

describe("FAQ and JSON-LD", () => {
  const s = buildChainSummary(bigMac, [
    city("austin-tx", { [W1]: 5.79, [W2]: 5.79 }),
    city("boston-ma", { [W1]: 5.89, [W2]: 5.89 }),
    city("chicago-il", { [W1]: 6.79, [W2]: 6.89 }),
  ])!;
  const faq = chainFaqItems(s);

  it("lists every city's price in one answer", () => {
    const all = faq.find((f) => f.q.includes("in each city"))!;
    assert.match(all.a, /Austin \$5\.79, Boston \$5\.89, Chicago \$6\.89/);
  });

  it("explains the change on the same cities", () => {
    const change = faq.find((f) => f.q.includes("changed"))!;
    assert.match(change.a, /previous weekly print/);
    assert.match(change.a, /cities priced in both weeks/);
  });

  it("emits valid WebPage+Dataset, FAQPage and BreadcrumbList that survive JSON", () => {
    const blocks = JSON.parse(JSON.stringify(buildChainJsonLd(s, faq)));
    const types = blocks.map((b: { "@type": string }) => b["@type"]);
    assert.deepEqual(types, ["WebPage", "FAQPage", "BreadcrumbList"]);
    const page = blocks[0];
    assert.equal(page.url, "https://burgerprice.com/prices/big-mac");
    assert.equal(page.mainEntity["@type"], "Dataset");
    assert.equal(page.mainEntity.variableMeasured.value, s.average);
    assert.equal(page.mainEntity.license, "https://creativecommons.org/licenses/by/4.0/");
    assert.equal(blocks[1].mainEntity.length, faq.length);
    for (const q of blocks[1].mainEntity) {
      assert.equal(q["@type"], "Question");
      assert.ok(q.acceptedAnswer.text.length > 0);
    }
    const crumbs = blocks[2].itemListElement;
    assert.deepEqual(
      crumbs.map((c: { item: string }) => c.item),
      [
        "https://burgerprice.com/",
        "https://burgerprice.com/prices",
        "https://burgerprice.com/prices/big-mac",
      ],
    );
  });
});

describe("index page", () => {
  const cities = [
    city("austin-tx", { [W2]: 5.79 }),
    city("boston-ma", { [W2]: 5.89 }),
    city("chicago-il", { [W2]: 6.89 }),
  ];
  const withShack = cities.map((c, i) => ({
    ...c,
    history: c.history.map((h) => ({
      ...h,
      raw_prices: [
        ...h.raw_prices,
        { restaurant: "Shake Shack", burger: "ShackBurger", price: 7.5 + i, source: "website", category: "casual" as const },
      ],
    })),
  }));
  const summaries = buildChainSummaries([bigMac, shack], withShack);

  it("rounds a total of 16010 cents over 20 cities to $8.01", () => {
    assert.equal(round2(8.004999999999999),8.01);
    assert.equal(round2(8.0049),8);
  });

  it("holds stale or missing weekly packs and generates a single matched release", () => {
    const week="2026-12-28";
    const full=summaries.map((s,i)=>({...s,weekOf:week,rows:CITY_ROSTER.map(c=>({...s.rows[0],name:c.name,slug:c.slug,price:6+i}))}));
    const pack=weeklyPack(full,week)!;
    assert.equal(pack.cents,100);
    assert.equal(pack.csv.trim().split("\n").length,21);
    assert.match(pack.copy,/chain_gap_20261228/);
    assert.equal(weeklyPack(full,"2027-01-04"),null);
    full[0].rows.pop();
    assert.equal(weeklyPack(full,week),null);
  });

  it("pairs the same city and week and calculates exact cents", () => {
    const [mac,shack] = summaries;
    assert.deepEqual(chainPairs([mac]), []);
    assert.deepEqual(chainPairs([mac,{...shack,weekOf:"1999-01-01"}]), []);
    const row = mac.rows[0];
    const pair = chainPairs([mac,{...shack,rows:[{...row,price:row.price+1.13}]}]);
    assert.equal(pair.length,1);
    assert.equal(pair[0].gap,113);
    assert.equal(pair[0].slug,row.slug);
    assert.match(pricesIndexFaqItems(summaries).at(-1)!.a,/model estimates/);
  });

  it("summarizes every chain that has a publishable week", () => {
    assert.deepEqual(summaries.map((s) => s.chain.slug), ["big-mac", "shackburger"]);
    assert.deepEqual(buildChainSummaries([shack], cities), []);
  });

  it("builds title, description, FAQ and JSON-LD from the summaries", () => {
    assert.equal(
      pricesIndexTitle(summaries),
      "Big Mac vs. ShackBurger Prices by City | Burger Price Index",
    );
    assert.match(pricesIndexDescription(summaries), /Big Mac \$6\.19, ShackBurger \$8\.50/);
    const faq = pricesIndexFaqItems(summaries);
    assert.match(faq[0].a, /McDonald's Big Mac/);
    assert.match(faq[1].q, /Five Guys/);
    const blocks = JSON.parse(JSON.stringify(buildPricesIndexJsonLd(summaries, faq)));
    assert.deepEqual(
      blocks.map((b: { "@type": string }) => b["@type"]),
      ["WebPage", "ItemList", "FAQPage", "BreadcrumbList"],
    );
    assert.equal(blocks[1].numberOfItems, 2);
  });

  it("copes with no chains", () => {
    assert.equal(pricesIndexTitle([]), "Chain Burger Prices by City | Burger Price Index");
    assert.match(pricesIndexFaqItems([])[0].a, /none yet/);
  });
});

describe("headerCities", () => {
  it("drops history and raw prices but keeps the current print", () => {
    const snap = {
      id: "s", city_id: "c", week_of: W2, bpi_score: 9, change_pct: 1, cheapest_price: 5,
      cheapest_restaurant: "A", most_expensive_price: 20, most_expensive_restaurant: "B",
      avg_price: 9, sample_size: 1, created_at: "x",
      raw_prices: [{ restaurant: "A", burger: "B", price: 5, source: "menu", category: "casual" as const }],
    };
    const slim = headerCities([
      {
        city: { id: "c", name: "Austin", state: "TX", slug: "austin-tx", lat: null, lng: null },
        currentSnapshot: snap,
        previousSnapshot: snap,
        spotlight: null,
        history: [snap, snap],
      },
    ]);
    assert.equal(slim[0].history.length, 0);
    assert.equal(slim[0].currentSnapshot?.raw_prices.length, 0);
    assert.equal(slim[0].currentSnapshot?.bpi_score, 9);
    assert.equal(slim[0].previousSnapshot, null);
  });
});

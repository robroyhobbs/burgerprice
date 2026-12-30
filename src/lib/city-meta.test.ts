import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";
import {
  buildCityBurgerCostFaq,
  buildCityCostSentence,
  buildCityMetaDescription,
  buildCityMetaTitle,
  CITY_META_DESCRIPTION_MAX,
  CITY_META_TITLE_MAX,
  cityDisplayName,
  type CityMetaInput,
} from "./city-meta.ts";

register(new URL("./ts-resolve-hook.mjs", import.meta.url));

const { buildCityFaqItems, buildCityPageJsonLd, buildFaqPageJsonLd } = await import(
  "./json-ld.ts"
);

/**
 * Week of Dec 14, 2026, as printed on the live city pages:
 * New York $18.66 (-15.5%), cheapest $6.39 at McDonald's, #2 of 20.
 * Nashville $11.56 (-13.0%), cheapest $5.49 at McDonald's, #19 of 20.
 */
const NEW_YORK: CityMetaInput = {
  name: "New York",
  slug: "new-york-ny",
  bpi: 18.66,
  changePct: -15.5,
  weekOf: "2026-12-14",
  cheapestPrice: 6.39,
  cheapestRestaurant: "McDonald's",
  rank: 2,
  printedCities: 20,
};

const NASHVILLE: CityMetaInput = {
  name: "Nashville",
  slug: "nashville-tn",
  bpi: 11.56,
  changePct: -13,
  weekOf: "2026-12-14T00:00:00.000Z",
  cheapestPrice: 5.49,
  cheapestRestaurant: "McDonald's",
  rank: 19,
  printedCities: 20,
};

const NY_TITLE = "Burger Prices in New York: BPI $18.66, Cheapest $6.39";
const NY_DESCRIPTION =
  "The weighted index in New York is $18.66 this week (week of Dec 14, 2026), down 15.5% from last week. Cheapest: $6.39 at McDonald's. Ranked #2 of 20 cities.";
const NY_SENTENCE =
  "The weighted index in New York is $18.66 this week (week of Dec 14, 2026), down 15.5% from last week, with the cheapest $6.39 at McDonald's, ranked #2 of 20 cities.";

const NASHVILLE_TITLE = "Burger Prices in Nashville: BPI $11.56, Cheapest $5.49";
const NASHVILLE_DESCRIPTION =
  "The weighted index in Nashville is $11.56 this week (week of Dec 14, 2026), down 13.0% from last week. Cheapest: $5.49 at McDonald's. Ranked #19 of 20 cities.";

const TITLE_SUFFIX = " | Burger Price Index";

describe("buildCityMetaTitle", () => {
  it("leads with burger prices, the average, and the cheapest, and drops the brand suffix past 65 characters", () => {
    const title = buildCityMetaTitle(NEW_YORK);
    assert.equal(title, NY_TITLE);
    assert.ok(title.length <= CITY_META_TITLE_MAX);
    assert.equal(title.includes(TITLE_SUFFIX), false);
    assert.equal(`${NY_TITLE}${TITLE_SUFFIX}`.length > CITY_META_TITLE_MAX, true);
  });

  it("keeps the brand suffix when the full title fits", () => {
    const full = `${NY_TITLE}${TITLE_SUFFIX}`;
    assert.equal(buildCityMetaTitle(NEW_YORK, full.length), full);
  });

  it("formats Nashville the same way and reads a timestamped week", () => {
    const title = buildCityMetaTitle(NASHVILLE);
    assert.equal(title, NASHVILLE_TITLE);
    assert.ok(title.length <= CITY_META_TITLE_MAX);
    const description = buildCityMetaDescription(NASHVILLE);
    assert.equal(description, NASHVILLE_DESCRIPTION);
    assert.ok(description.length <= CITY_META_DESCRIPTION_MAX);
    assert.match(buildCityMetaDescription(NASHVILLE, NASHVILLE_DESCRIPTION.length - 1), /Ranked #19 of 20\.$/);
    const faq = buildCityBurgerCostFaq(NASHVILLE);
    assert.ok(faq);
    assert.match(faq.a, /Ranked #19 of 20 cities\.$/);
    assert.equal(faq.a,description);
  });

  it("writes Washington as Washington, D.C.", () => {
    const title = buildCityMetaTitle({
      ...NEW_YORK,
      name: "Washington",
      slug: "washington-dc",
      bpi: 18.2,
      cheapestPrice: 8.5,
    });
    assert.equal(
      title,
      "Burger Prices in Washington, D.C.: BPI $18.20, Cheapest $8.50",
    );
    assert.equal(cityDisplayName("Washington", "washington-dc"), "Washington, D.C.");
    assert.ok(title.length <= CITY_META_TITLE_MAX);
  });

  it("falls back when the print or the cheapest price is missing", () => {
    const fallback = `Burger Prices in New York${TITLE_SUFFIX}`;
    const blanks: CityMetaInput[] = [
      { ...NEW_YORK, bpi: null },
      { ...NEW_YORK, bpi: 0 },
      { ...NEW_YORK, bpi: Number.NaN },
      { ...NEW_YORK, cheapestPrice: null },
      { ...NEW_YORK, cheapestPrice: 0 },
    ];
    for (const input of blanks) {
      const title = buildCityMetaTitle(input);
      assert.equal(title, fallback);
      assert.equal(title.includes("$"), false);
      assert.equal(title.includes("NaN"), false);
    }
  });

  it("keeps the cheapest price in the title when the restaurant name is blank", () => {
    assert.equal(
      buildCityMetaTitle({ ...NEW_YORK, cheapestRestaurant: "  " }),
      NY_TITLE,
    );
    const description = buildCityMetaDescription({
      ...NEW_YORK,
      cheapestRestaurant: " ",
    });
    assert.equal(description.includes("Cheapest:"), false);
    assert.match(description, /\$18\.66/);
    assert.equal(description.includes("NaN"), false);
  });

  it("drops the cheapest clause before it drops the average when a long name still doesn't fit", () => {
    const name = "A".repeat(30);
    const title = buildCityMetaTitle({ ...NEW_YORK, name, slug: "long-city" });
    assert.equal(title, `Burger Prices in ${name}: BPI $18.66`);
    assert.ok(title.length <= CITY_META_TITLE_MAX);
    assert.equal(title.includes("Cheapest"), false);
  });
});

describe("buildCityMetaDescription", () => {
  it("answers with the average, the week, the move, the cheapest restaurant, and the rank", () => {
    const description = buildCityMetaDescription(NEW_YORK);
    assert.equal(description, NY_DESCRIPTION);
    assert.ok(description.length <= CITY_META_DESCRIPTION_MAX);
  });

  it("says unchanged or up, and uses the singular when one city printed", () => {
    assert.equal(
      buildCityMetaDescription({ ...NEW_YORK, changePct: 0, rank: 1, printedCities: 1 }),
      "The weighted index in New York is $18.66 this week (week of Dec 14, 2026), unchanged from last week. Cheapest: $6.39 at McDonald's. Ranked #1 of 1 city.",
    );
    assert.match(
      buildCityMetaDescription({ ...NEW_YORK, changePct: 3.5 }),
      /up 3\.5% from last week/,
    );
  });

  it("omits a missing move, a missing week, and a rank that is not on the board", () => {
    const description = buildCityMetaDescription({
      ...NEW_YORK,
      changePct: null,
      weekOf: null,
      rank: 0,
    });
    assert.equal(
      description,
      "The weighted index in New York is $18.66 this week. Cheapest: $6.39 at McDonald's.",
    );
    assert.equal(description.includes("NaN"), false);
    assert.equal(description.includes("Ranked"), false);

    const overRank = buildCityMetaDescription({ ...NEW_YORK, rank: 21 });
    assert.equal(overRank.includes("Ranked"), false);
  });

  it("returns a description with no dollars when nothing has printed", () => {
    for (const bpi of [null, 0, Number.NaN, Number.NEGATIVE_INFINITY]) {
      const description = buildCityMetaDescription({ ...NEW_YORK, bpi });
      assert.equal(
        description,
        "Burger prices in New York, tracked weekly by the Burger Price Index.",
      );
      assert.equal(description.includes("$"), false);
      assert.equal(description.includes("NaN"), false);
    }
  });

  it("drops the rank, then the restaurant, before it drops the dollar answer", () => {
    const restaurant = "R".repeat(80);
    const description = buildCityMetaDescription({
      ...NEW_YORK,
      cheapestRestaurant: restaurant,
    });
    assert.ok(description.length <= CITY_META_DESCRIPTION_MAX);
    assert.match(description, /\$18\.66/);
    assert.match(description, /down 15\.5% from last week/);
    assert.equal(description.includes(restaurant), false);
    assert.equal(description.includes("Ranked"), false);

    const medium = "R".repeat(30);
    const kept = buildCityMetaDescription({
      ...NEW_YORK,
      cheapestRestaurant: medium,
    });
    assert.ok(kept.length <= CITY_META_DESCRIPTION_MAX);
    assert.equal(kept.includes(medium), true);
    assert.equal(kept.includes("Ranked"), false);
    assert.match(kept, /week of Dec 14, 2026/);
  });

  it("does not print a non-finite week-over-week change", () => {
    const description = buildCityMetaDescription({
      ...NEW_YORK,
      changePct: Number.NaN,
    });
    assert.equal(description.includes("NaN"), false);
    assert.match(
      description,
      /is \$18\.66 this week \(week of Dec 14, 2026\)\. Cheapest:/,
    );
  });
});

describe("buildCityCostSentence", () => {
  it("is one sentence with the average, the move, the cheapest restaurant, and a rankings link label", () => {
    const sentence = buildCityCostSentence(NEW_YORK);
    assert.ok(sentence);
    assert.equal(sentence.city, "New York");
    assert.equal(sentence.text, NY_SENTENCE);
    assert.equal(
      `${sentence.beforeRank}${sentence.rankLabel}${sentence.afterRank}`,
      sentence.text,
    );
    assert.equal(sentence.rankLabel, "ranked #2 of 20 cities");
    assert.equal(sentence.text.endsWith("."), true);
    assert.equal(/\.\s/.test(sentence.text), false);
  });

  it("leaves the rank off when the city is not on the printed board", () => {
    const sentence = buildCityCostSentence({ ...NEW_YORK, rank: null, printedCities: 20 });
    assert.ok(sentence);
    assert.equal(sentence.rankLabel, null);
    assert.equal(sentence.afterRank, "");
    assert.equal(sentence.beforeRank, sentence.text);
    assert.equal(sentence.text.includes("ranked"), false);
  });

  it("is omitted when there is no positive print", () => {
    assert.equal(buildCityCostSentence({ ...NEW_YORK, bpi: null }), null);
    assert.equal(buildCityCostSentence({ ...NEW_YORK, bpi: 0 }), null);
  });
});

describe("buildCityBurgerCostFaq", () => {
  it("asks the cost question and answers with the full snippet", () => {
    const faq = buildCityBurgerCostFaq(NEW_YORK);
    assert.deepEqual(faq, {
      q: "How much does a burger cost in New York?",
      a: NY_DESCRIPTION,
    });
    assert.equal(
      buildCityBurgerCostFaq({
        ...NEW_YORK,
        name: "Washington",
        slug: "washington-dc",
      })?.q,
      "How much does a burger cost in Washington, D.C.?",
    );
  });

  it("is omitted when the city has no print", () => {
    assert.equal(buildCityBurgerCostFaq({ ...NEW_YORK, bpi: null }), null);
  });

  it("is the first city FAQ and is mirrored in FAQPage JSON-LD exactly once", () => {
    const items = buildCityFaqItems({
      name: "New York",
      state: "NY",
      slug: "new-york-ny",
      bpi: 18.66,
      changePct: -15.5,
      weekOf: "2026-12-14",
      rank: 2,
      totalCities: 20,
      nationalAvg: 14.91,
      cheapestRestaurant: "McDonald's",
      cheapestPrice: 6.39,
      mostExpensiveRestaurant: "Minetta Tavern",
      mostExpensivePrice: 28,
      sampleSize: 12,
      peerCities: [],
      history: null,
    });
    const questions = items.map((item) => item.q);
    assert.equal(questions[0], "How much does a burger cost in New York?");
    assert.equal(questions.filter((q) => q === questions[0]).length, 1);
    assert.equal(items[0].a, NY_DESCRIPTION);
    assert.equal(
      questions.includes("What is New York's Burger Price Index this week?"),
      true,
    );
    assert.equal(
      questions.includes("What's the cheapest and most expensive burger in New York?"),
      true,
    );

    const entities = buildFaqPageJsonLd(items).mainEntity as {
      name: string;
      acceptedAnswer: { text: string };
    }[];
    assert.equal(entities[0].name, items[0].q);
    assert.equal(entities[0].acceptedAnswer.text, items[0].a);
  });

  it("does not add the cost question when the city has no print", () => {
    const items = buildCityFaqItems({
      name: "New York",
      state: "NY",
      slug: "new-york-ny",
      bpi: null,
      changePct: null,
      weekOf: null,
      rank: 0,
      totalCities: 20,
      nationalAvg: null,
      cheapestRestaurant: null,
      cheapestPrice: null,
      mostExpensiveRestaurant: null,
      mostExpensivePrice: null,
      sampleSize: null,
      peerCities: [],
    });
    assert.equal(
      items.some((item) => item.q === "How much does a burger cost in New York?"),
      false,
    );
  });
});

describe("city WebPage JSON-LD", () => {
  it("uses the same title and description as the meta tags", () => {
    const jsonLd = buildCityPageJsonLd(
      {
        city: {
          id: "ny",
          name: "New York",
          state: "NY",
          slug: "new-york-ny",
          lat: null,
          lng: null,
        },
        currentSnapshot: {
          id: "s",
          city_id: "ny",
          week_of: "2026-12-14",
          bpi_score: 18.66,
          change_pct: -15.5,
          cheapest_price: 6.39,
          cheapest_restaurant: "McDonald's",
          most_expensive_price: 28,
          most_expensive_restaurant: "Minetta Tavern",
          avg_price: 18.66,
          sample_size: 12,
          raw_prices: [],
          created_at: "2026-12-14",
        },
        previousSnapshot: null,
        spotlight: null,
        history: [],
      },
      { rank: 2, printedCities: 20 },
    );
    assert.equal(jsonLd.name, NY_TITLE);
    assert.equal(jsonLd.description, NY_DESCRIPTION);
  });
});

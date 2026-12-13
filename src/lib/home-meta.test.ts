import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildHomeAveragePriceFaq,
  buildHomeMetaDescription,
  buildHomeMetaTitle,
  GENERIC_HOME_DESCRIPTION,
  GENERIC_HOME_TITLE,
  HOME_META_DESCRIPTION_MAX,
  HOME_META_TITLE_MAX,
  homeMetaInputFromNational,
  type HomeMetaInput,
} from "./home-meta.ts";

/** Live national print, week of 2026-12-07. */
const LIVE: HomeMetaInput = {
  avgBpi: 14.91,
  weekOf: "2026-12-07",
  changePct: 3.5,
  cityCount: 10,
  cheapestCity: "Austin, TX",
  priciestCity: "New York, NY",
};

const SHORT_TITLE =
  "Average Burger Price in the US: $14.91 | Burger Price Index";
const WEEK_TITLE =
  "Average Burger Price in the US: $14.91 (Week of Dec 7) | Burger Price Index";
const LIVE_DESCRIPTION =
  "The average US burger costs $14.91 this week (+3.5%), across 10 cities. Cheapest: Austin. Priciest: New York. Updated every Monday.";

describe("buildHomeMetaTitle", () => {
  it("drops the week when the full title is past the limit and keeps the dollars", () => {
    assert.ok(WEEK_TITLE.length > HOME_META_TITLE_MAX);
    assert.equal(buildHomeMetaTitle(LIVE), SHORT_TITLE);
    assert.ok(SHORT_TITLE.length <= HOME_META_TITLE_MAX);
    assert.match(SHORT_TITLE, /\$14\.91/);
    assert.equal(SHORT_TITLE.includes("Week of"), false);
  });

  it("keeps the week when that title fits", () => {
    assert.equal(WEEK_TITLE.length, 75);
    assert.equal(buildHomeMetaTitle(LIVE, WEEK_TITLE.length), WEEK_TITLE);
    assert.equal(buildHomeMetaTitle({ ...LIVE, weekOf: null }), SHORT_TITLE);
  });

  it("returns the generic title when there is no positive print", () => {
    const blanks: Array<HomeMetaInput["avgBpi"]> = [null, 0, -1, Number.NaN, Number.POSITIVE_INFINITY];
    for (const avgBpi of blanks) {
      const title = buildHomeMetaTitle({ ...LIVE, avgBpi });
      assert.equal(title, GENERIC_HOME_TITLE);
      assert.equal(title.includes("$"), false);
      assert.equal(title.includes("NaN"), false);
    }
  });
});

describe("buildHomeMetaDescription", () => {
  it("quotes the live print, the move, the city count, and short city names", () => {
    const description = buildHomeMetaDescription(LIVE);
    assert.equal(description, LIVE_DESCRIPTION);
    assert.ok(description.length <= HOME_META_DESCRIPTION_MAX);
    assert.equal(description.includes("TX"), false);
    assert.equal(description.includes("NY"), false);
  });

  it("returns the generic description for $0.00, $NaN, and a missing print", () => {
    for (const avgBpi of [null, 0, Number.NaN, Number.NEGATIVE_INFINITY]) {
      const description = buildHomeMetaDescription({ ...LIVE, avgBpi });
      assert.equal(description, GENERIC_HOME_DESCRIPTION);
      assert.equal(description.includes("$0.00"), false);
      assert.equal(description.includes("NaN"), false);
    }
  });

  it("omits a non-finite week-over-week change instead of printing NaN", () => {
    const description = buildHomeMetaDescription({
      ...LIVE,
      changePct: Number.NaN,
    });
    assert.equal(description.includes("NaN"), false);
    assert.match(description, /costs \$14\.91 this week, across 10 cities/);
  });

  it("signs a decline and uses the singular when one city printed", () => {
    const description = buildHomeMetaDescription({
      ...LIVE,
      changePct: -1.2,
      cityCount: 1,
      cheapestCity: "Austin",
      priciestCity: "Austin",
    });
    assert.equal(
      description,
      "The average US burger costs $14.91 this week (-1.2%), across 1 city. Cheapest and priciest: Austin. Updated every Monday.",
    );
  });

  it("drops trailing clauses when city names blow past 160 characters", () => {
    const description = buildHomeMetaDescription({
      ...LIVE,
      cheapestCity: "A".repeat(80),
      priciestCity: "B".repeat(80),
    });
    assert.ok(description.length <= HOME_META_DESCRIPTION_MAX);
    assert.match(description, /\$14\.91/);
    assert.equal(description.includes("A".repeat(80)), false);
    assert.match(description, /Updated every Monday\.$/);
  });
});

describe("buildHomeAveragePriceFaq", () => {
  it("answers with the same print, week, move, and cities", () => {
    const faq = buildHomeAveragePriceFaq(LIVE);
    assert.ok(faq);
    assert.equal(
      faq.q,
      "What is the average price of a burger in the US?",
    );
    assert.equal(
      faq.a,
      "The average US burger costs $14.91 for the week of Dec 7, 2026 (+3.5% WoW), across 10 cities. Austin is the value trade; New York prints the premium. Updated every Monday.",
    );
  });

  it("is omitted when the national print is missing or not a price", () => {
    assert.equal(buildHomeAveragePriceFaq({ ...LIVE, avgBpi: null }), null);
    assert.equal(buildHomeAveragePriceFaq({ ...LIVE, avgBpi: 0 }), null);
    assert.equal(
      buildHomeAveragePriceFaq({ ...LIVE, avgBpi: Number.NaN }),
      null,
    );
  });
});

describe("homeMetaInputFromNational", () => {
  it("uses the latest national print and only cities on that week", () => {
    const input = homeMetaInputFromNational({
      history: [
        { week_of: "2026-11-30", avg_bpi: 14.4, city_count: 9 },
        { week_of: "2026-12-07", avg_bpi: 14.91, city_count: 10 },
      ],
      changePct: 3.5,
      cities: [
        { name: "Cheapville", slug: "cheapville", bpi: 1, weekOf: "2026-11-30" },
        { name: "Austin, TX", slug: "austin-tx", bpi: 9.82, weekOf: "2026-12-07" },
        { name: "New York, NY", slug: "new-york-ny", bpi: 22.07, weekOf: "2026-12-07" },
        { name: "Boston", slug: "boston-ma", bpi: 0, weekOf: "2026-12-07" },
      ],
    });
    assert.equal(input.avgBpi, 14.91);
    assert.equal(input.weekOf, "2026-12-07");
    assert.equal(input.changePct, 3.5);
    assert.equal(input.cityCount, 10);
    assert.equal(input.cheapestCity, "Austin, TX");
    assert.equal(input.priciestCity, "New York, NY");
    assert.equal(buildHomeMetaTitle(input), SHORT_TITLE);
    assert.equal(buildHomeMetaDescription(input), LIVE_DESCRIPTION);
  });

  it("sorts by week, not array order, and drops a non-finite move", () => {
    const input = homeMetaInputFromNational({
      history: [
        { week_of: "2026-12-07", avg_bpi: 14.91, city_count: 10 },
        { week_of: "2026-11-30", avg_bpi: 14.4, city_count: 10 },
      ],
      changePct: Number.NaN,
      cities: [],
    });
    assert.equal(input.avgBpi, 14.91);
    assert.equal(input.weekOf, "2026-12-07");
    assert.equal(input.changePct, null);
    assert.equal(input.cityCount, 10);
    assert.equal(buildHomeMetaTitle({ ...input, avgBpi: null }), GENERIC_HOME_TITLE);
  });

  it("falls back to the generic lines when nothing has printed", () => {
    const input = homeMetaInputFromNational({
      history: [],
      changePct: null,
      cities: [],
    });
    assert.equal(buildHomeMetaTitle(input), GENERIC_HOME_TITLE);
    assert.equal(buildHomeMetaDescription(input), GENERIC_HOME_DESCRIPTION);
    assert.equal(buildHomeAveragePriceFaq(input), null);
  });
});

describe("home meta city display names", () => {
  it("writes DC as Washington, D.C. so it doesn't read as the state", async () => {
    const { homeMetaInputFromNational, buildHomeMetaDescription } = await import("./home-meta.ts");
    const input = homeMetaInputFromNational({
      history: [{ week_of: "2026-12-14", avg_bpi: 14, city_count: 3 }],
      changePct: 0.4,
      cities: [
        { name: "Austin", slug: "austin-tx", bpi: 9.8, weekOf: "2026-12-14" },
        { name: "Chicago", slug: "chicago-il", bpi: 14.3, weekOf: "2026-12-14" },
        { name: "Washington", slug: "washington-dc", bpi: 18.2, weekOf: "2026-12-14" },
      ],
    });
    assert.equal(input.priciestCity, "Washington, D.C.");
    assert.match(buildHomeMetaDescription(input), /Priciest: Washington, D\.C\./);
  });
});

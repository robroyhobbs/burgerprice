import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { liveCitiesForWeek } from "./city-roster.ts";
import { formatCityLlmsLine, newCityClause } from "./llms-txt.ts";

describe("liveCitiesForWeek", () => {
  const rows = [
    { slug: "chicago-il" },
    { slug: "dallas-tx" },
    { slug: "san-diego-ca" },
    { slug: "not-on-roster" },
  ];
  it("keeps launch-week cities out of the week before launch", () => {
    assert.deepEqual(
      liveCitiesForWeek(rows, "2026-12-07").map((r) => r.slug),
      ["chicago-il", "not-on-roster"],
    );
  });
  it("includes them from launch week on", () => {
    assert.equal(liveCitiesForWeek(rows, "2026-12-14").length, 4);
    assert.equal(liveCitiesForWeek(rows, "2026-12-21").length, 4);
  });
});

describe("llms.txt new-city clause", () => {
  const snap = {
    week_of: "2026-12-14",
    bpi_score: 13.41,
    change_pct: null,
    cheapest_price: 4.15,
    cheapest_restaurant: "Keller's Drive-In",
    most_expensive_price: 24,
    most_expensive_restaurant: "Al Biernat's",
    sample_size: 12,
  };
  const base = {
    name: "Dallas",
    state: "TX",
    url: "https://burgerprice.com/cities/dallas-tx",
    csvUrl: "https://burgerprice.com/data/bpi.csv?city=dallas-tx",
    snapshot: snap,
    rank: { rank: 5, total: 20 },
  };

  it("a first print says new instead of a board rank", () => {
    const line = formatCityLlmsLine({ ...base, newCityPrints: 1 });
    assert.match(line, /new city \(first weekly print; ranked once it has 8 weekly prints\)/);
    assert.doesNotMatch(line, /#5 of 20/);
  });

  it("an established city keeps its rank text exactly", () => {
    const line = formatCityLlmsLine({ ...base, name: "Chicago", newCityPrints: null });
    assert.match(line, /; #5 of 20, priciest first\. CSV:/);
    assert.doesNotMatch(line, /new city/);
  });

  it("counts prints until it ranks", () => {
    assert.equal(
      newCityClause(3),
      "new city (3 weekly prints so far; ranked once it has 8 weekly prints)",
    );
    assert.equal(newCityClause(0), null);
    assert.equal(newCityClause(null), null);
  });
});

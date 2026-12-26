import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCitiesMeta,
  CITIES_META_DESCRIPTION_MAX,
  CITIES_META_TITLE_MAX,
} from "./cities-meta.ts";

const WEEK = "2026-12-21";

describe("buildCitiesMeta", () => {
  it("names the floor and ceiling of the latest print", () => {
    const meta = buildCitiesMeta([
      { name: "New York, NY", bpi: 20.89, weekOf: WEEK },
      { name: "Austin, TX", bpi: 10.08, weekOf: WEEK },
      { name: "Boston, MA", bpi: 16.37, weekOf: WEEK },
    ]);
    assert.ok(meta);
    assert.equal(meta.title, "Burger Prices by City: Austin $10.08 to New York $20.89");
    assert.match(meta.description, /^Average burger price in 3 US cities, week of Dec 21, 2026: cheapest Austin \$10\.08, priciest New York \$20\.89, 3-city avg \$15\.78\./);
    assert.ok(meta.title.length <= CITIES_META_TITLE_MAX);
    assert.ok(meta.description.length <= CITIES_META_DESCRIPTION_MAX);
  });

  it("ignores cities whose last print is an older week", () => {
    const meta = buildCitiesMeta([
      { name: "Austin", bpi: 9.5, weekOf: "2026-12-14" },
      { name: "Denver", bpi: 11.93, weekOf: WEEK },
      { name: "Miami", bpi: 17.56, weekOf: WEEK },
    ]);
    assert.ok(meta);
    assert.equal(meta.title, "Burger Prices by City: Denver $11.93 to Miami $17.56");
  });

  it("returns null without two usable prints", () => {
    assert.equal(buildCitiesMeta([]), null);
    assert.equal(
      buildCitiesMeta([
        { name: "Austin", bpi: 10, weekOf: WEEK },
        { name: "Boston", bpi: null, weekOf: WEEK },
        { name: "Chicago", bpi: 0, weekOf: WEEK },
        { name: "Dallas", bpi: 12, weekOf: "bad" },
      ]),
      null,
    );
  });

  it("falls back to short copy when names run long", () => {
    const meta = buildCitiesMeta([
      { name: "Llanfairpwllgwyngyll Junction Heights", bpi: 10, weekOf: WEEK },
      { name: "Truth or Consequences Northside Village", bpi: 30, weekOf: WEEK },
    ]);
    assert.ok(meta);
    assert.equal(meta.title, "Burger Prices in 2 US Cities, Ranked");
    assert.ok(meta.description.length <= CITIES_META_DESCRIPTION_MAX);
  });
});

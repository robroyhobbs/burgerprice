import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildRankingsMeta,
  RANKINGS_META_DESCRIPTION_MAX,
  RANKINGS_META_TITLE_MAX,
} from "./rankings-meta";

const wk = "2026-12-21";

describe("buildRankingsMeta", () => {
  it("ranks highest BPI first and names the cheapest last", () => {
    const meta = buildRankingsMeta([
      { name: "Austin, TX", bpi: 10.08, weekOf: wk },
      { name: "New York, NY", bpi: 20.89, weekOf: wk },
      { name: "Boston, MA", bpi: 18.5, weekOf: wk },
      { name: "Seattle, WA", bpi: 17.25, weekOf: wk },
    ]);
    assert.ok(meta);
    assert.match(meta.title, /New York #1 \$20\.89/);
    assert.match(meta.title, /Austin #4 \$10\.08/);
    assert.match(meta.description, /Dec 21, 2026/);
    assert.match(meta.description, /#1 New York \$20\.89, #2 Boston \$18\.50, #3 Seattle \$17\.25/);
    assert.match(meta.description, /Cheapest of 4: Austin \$10\.08/);
    assert.ok(meta.title.length <= RANKINGS_META_TITLE_MAX);
    assert.ok(meta.description.length <= RANKINGS_META_DESCRIPTION_MAX);
  });

  it("only counts cities on the newest week", () => {
    const meta = buildRankingsMeta([
      { name: "Austin, TX", bpi: 10, weekOf: wk },
      { name: "Boston, MA", bpi: 18, weekOf: wk },
      { name: "Miami, FL", bpi: 40, weekOf: "2026-12-14" },
    ]);
    assert.ok(meta);
    assert.doesNotMatch(meta.title + meta.description, /Miami/);
    assert.match(meta.title, /Boston #1/);
  });

  it("returns null without a usable board", () => {
    assert.equal(buildRankingsMeta([]), null);
    assert.equal(buildRankingsMeta([{ name: "Austin, TX", bpi: 10, weekOf: wk }]), null);
    assert.equal(
      buildRankingsMeta([
        { name: "Austin, TX", bpi: null, weekOf: wk },
        { name: "Boston, MA", bpi: 0, weekOf: wk },
      ]),
      null,
    );
  });

  it("falls back to short copy when names run long", () => {
    const long = "Saint Petersburg-Clearwater-Largo Metro";
    const meta = buildRankingsMeta([
      { name: long, bpi: 20, weekOf: wk },
      { name: long + " South", bpi: 19, weekOf: wk },
      { name: long + " North", bpi: 18, weekOf: wk },
      { name: long + " East", bpi: 10, weekOf: wk },
    ]);
    assert.ok(meta);
    assert.ok(meta.title.length <= RANKINGS_META_TITLE_MAX);
    assert.equal(meta.title, "Burger Price Rankings: 4 US Cities This Week");
  });
});

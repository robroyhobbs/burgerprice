import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { onlyCitiesWithPrints } from "./data.ts";

const printed = (slug: string) => ({ slug, history: [{ week_of: "2026-12-07" }] });
const empty = (slug: string) => ({ slug, history: [] });

describe("onlyCitiesWithPrints", () => {
  it("hides roster cities that have not printed yet", () => {
    const out = onlyCitiesWithPrints([
      empty("atlanta-ga"),
      printed("austin-tx"),
      empty("dallas-tx"),
      printed("boston-ma"),
    ]);
    assert.deepEqual(out.map((c) => c.slug), ["austin-tx", "boston-ma"]);
  });

  it("shows a city the moment it has one snapshot", () => {
    const out = onlyCitiesWithPrints([printed("dallas-tx"), printed("austin-tx")]);
    assert.equal(out.length, 2);
  });

  it("keeps everything when nothing has printed (fresh database)", () => {
    const out = onlyCitiesWithPrints([empty("a"), empty("b")]);
    assert.equal(out.length, 2);
  });
});

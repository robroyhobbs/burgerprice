import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";
import type { SnapshotLike } from "./city-readout.ts";

register(new URL("./ts-resolve-hook.mjs", import.meta.url));

const {
  NEW_CITY_NOTE,
  NEW_CITY_PRINTS,
  isNewCity,
  trackedPrintCount,
} = await import("./city-tenure.ts");

function weekly(count: number): SnapshotLike[] {
  const prints: SnapshotLike[] = [];
  let t = Date.parse("2026-12-14T00:00:00Z");
  for (let i = 0; i < count; i++) {
    prints.push({
      week_of: new Date(t).toISOString().slice(0, 10),
      bpi_score: 12,
      change_pct: null,
    });
    t += 7 * 24 * 60 * 60 * 1000;
  }
  return prints;
}

describe("New badge threshold", () => {
  it("is on below 8 tracked prints and off at 8", () => {
    assert.equal(NEW_CITY_PRINTS, 8);
    assert.equal(
      NEW_CITY_NOTE,
      "Records and long-run stats unlock after 8 weekly prints.",
    );
    assert.equal(isNewCity(0), true);
    assert.equal(isNewCity(7), true);
    assert.equal(isNewCity(trackedPrintCount(weekly(7))), true);
    assert.equal(isNewCity(8), false);
    assert.equal(isNewCity(trackedPrintCount(weekly(8))), false);
    assert.equal(
      trackedPrintCount([
        { week_of: "2026-12-14", bpi_score: 0, change_pct: null },
        { week_of: "2026-12-21", bpi_score: 12, change_pct: null },
      ]),
      1,
    );
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { headerCoverage } from "./header-coverage.ts";

const c = (week: string | null) => ({ currentSnapshot: week ? { week_of: week } : null });

describe("headerCoverage", () => {
  it("counts only cities printed in the latest week (18 of 20 partial)", () => {
    const cities = [...Array.from({ length: 18 }, () => c("2026-12-14")), c("2026-12-07"), c("2026-12-07")];
    const r = headerCoverage(cities);
    assert.equal(r.latestWeek, "2026-12-14");
    assert.equal(r.printed.length, 18);
  });
  it("uses the max week even when the first city is behind", () => {
    const r = headerCoverage([c("2026-12-07"), c("2026-12-14")]);
    assert.equal(r.latestWeek, "2026-12-14");
    assert.equal(r.printed.length, 1);
  });
  it("full week counts everyone", () => {
    assert.equal(headerCoverage([c("2026-12-14"), c("2026-12-14")]).printed.length, 2);
  });
  it("no snapshots: no week, keeps the list", () => {
    const r = headerCoverage([c(null)]);
    assert.equal(r.latestWeek, null);
    assert.equal(r.printed.length, 1);
  });
});

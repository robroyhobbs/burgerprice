import assert from "node:assert/strict";
import { describe, it } from "node:test";
// @ts-expect-error plain ESM helper without type declarations
import { needsBackup, verifyAfter, shouldRegenerate } from "../../scripts/backup-decision.mjs";

const base = {
  status: "ok",
  index_fresh: true,
  expected_week: "2026-12-14",
  expected_week_printed_cities: 20,
  expected_cities: 20,
  last_collect: { week_of: "2026-12-14", status: "ok", failed_cities: 0 },
};
const h = (over: Record<string, unknown>, last: Record<string, unknown> = {}) => ({
  ...base,
  ...over,
  last_collect: { ...base.last_collect, ...last },
});

describe("backup collect decision", () => {
  it("skips a complete week", () => {
    assert.deepEqual(needsBackup(base), { run: false, reasons: [] });
  });

  it("fires when the scheduler run was cut off before it recorded (last collect is last week)", () => {
    const r = needsBackup(h({ expected_week_printed_cities: 7 }, { week_of: "2026-12-07" }));
    assert.equal(r.run, true);
    assert.ok(r.reasons.includes("last_collect_not_expected_week"));
    assert.ok(r.reasons.includes("printed_7_of_20"));
  });

  it("fires when fewer cities printed than the roster expects even if last collect looks ok", () => {
    const r = needsBackup(h({ expected_week_printed_cities: 18 }));
    assert.deepEqual(r.reasons, ["printed_18_of_20"]);
  });

  it("still fires on stale index or failed cities", () => {
    assert.ok(needsBackup(h({ index_fresh: false })).reasons.includes("index_stale"));
    const noCounts = { index_fresh: true, expected_week: "2026-12-14", last_collect: { week_of: "2026-12-14", failed_cities: 1 } };
    assert.ok(needsBackup(noCounts).reasons.includes("last_collect_failed_cities"));
  });

  it("a complete printed count wins over a failed city in the last run (Dec 14: Seattle printed, spotlight 429'd)", () => {
    assert.equal(verifyAfter(h({}, { failed_cities: 1, status: "partial" })).ok, true);
  });

  it("works against an older health without the new fields", () => {
    const old = { index_fresh: true, expected_week: "2026-12-07", last_collect: { week_of: "2026-12-07", failed_cities: 0 } };
    assert.equal(needsBackup(old).run, false);
  });

  it("today's live shape (Dec 7 week, 10 of 10) does not fire", () => {
    const live = h({ expected_week: "2026-12-07", expected_week_printed_cities: 10, expected_cities: 10 }, { week_of: "2026-12-07" });
    assert.equal(needsBackup(live).run, false);
    assert.equal(needsBackup(live, true).run, true);
  });

  it("verify requires the full roster count", () => {
    assert.equal(verifyAfter(base).ok, true);
    assert.equal(verifyAfter(h({ expected_week_printed_cities: 19 })).ok, false);
  });
});

describe("regenerate after a split week", () => {
  const collect = (collected: number, existing: number) => ({
    week_of: "2026-12-14",
    cities_collected: collected,
    results: Object.fromEntries([
      ...Array.from({ length: collected }, (_, i) => [`c${i}`, 14]),
      ...Array.from({ length: existing }, (_, i) => [`e${i}`, -1]),
    ]),
  });

  it("regenerates when this run filled some cities and others were already printed", () => {
    assert.equal(shouldRegenerate(collect(9, 11), base).run, true);
  });
  it("does not when one run printed everything", () => {
    assert.equal(shouldRegenerate(collect(20, 0), base).run, false);
  });
  it("regenerates when an earlier run completed the week (edition may be missing)", () => {
    assert.equal(shouldRegenerate(collect(0, 20), base).run, true);
  });
  it("regenerates when the backup fills the last city", () => {
    assert.equal(shouldRegenerate(collect(1, 19), base).run, true);
  });
  it("does not while the week is still incomplete", () => {
    assert.equal(shouldRegenerate(collect(5, 11), h({ expected_week_printed_cities: 16 })).run, false);
  });
  it("does not for a different week", () => {
    assert.equal(shouldRegenerate({ ...collect(9, 11), week_of: "2026-12-07" }, base).run, false);
  });
});

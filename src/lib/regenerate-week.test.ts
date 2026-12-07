import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { regenerateWeek, type RegenerateDeps } from "./regenerate-week.ts";
import type { WeekSnapshotRow } from "./collect-store.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

function snap(slug: string, bpi: number): WeekSnapshotRow {
  return {
    slug,
    name: slug,
    state: "XX",
    bpi,
    change: null,
    cheapest: { restaurant: "A", price: 5 },
    mostExpensive: { restaurant: "B", price: 30 },
  };
}

function harness(slugs: string[], present: string[], opts: { failNewsletter?: boolean } = {}) {
  const writes: string[] = [];
  const seen: { cities?: number; national?: number | null } = {};
  const deps: RegenerateDeps = {
    store: {
      listCities: async () => slugs.map((slug) => ({ id: slug, slug, name: slug, state: "XX" })),
      listWeekSnapshots: async () => present.map((s) => snap(s, 20)),
      latestPriorWeek: async () => "2026-11-30",
      listWeekScores: async () => present.map((slug) => ({ slug, bpi: 10 })),
      upsertMarketReport: async (r) => void writes.push(`market:${r.week_of}`),
      replaceNewsletter: async (r) => void writes.push(`newsletter:${r.week_of}:${r.headline}`),
    },
    generateMarketReport: async ({ cities }) => {
      seen.cities = cities.length;
      return { headline: "M", summary: "s", factors: [] };
    },
    generateNewsletter: async ({ nationalChangePct }) => {
      seen.national = nationalChangePct;
      if (opts.failNewsletter) throw new Error("429");
      return { headline: "N" };
    },
    sleep: async () => {},
  };
  return { deps, writes, seen };
}

describe("regenerateWeek", () => {
  it("rebuilds market report and edition from every city in the week", async () => {
    const h = harness(["a", "b", "c"], ["a", "b", "c"]);
    const r = await regenerateWeek("2026-12-07", { dryRun: false }, h.deps);
    assert.equal(r.status, "regenerated");
    assert.equal(h.seen.cities, 3);
    assert.equal(h.seen.national, 100);
    assert.deepEqual(h.writes, ["market:2026-12-07", "newsletter:2026-12-07:N"]);
  });

  it("refuses when a city is missing unless allow_partial", async () => {
    const h = harness(["a", "b", "c"], ["a", "b"]);
    const r = await regenerateWeek("2026-12-07", { dryRun: false }, h.deps);
    assert.equal(r.status, "incomplete");
    assert.deepEqual(r.missing, ["c"]);
    assert.deepEqual(h.writes, []);
  });

  it("dry run writes nothing", async () => {
    const h = harness(["a", "b"], ["a", "b"]);
    const r = await regenerateWeek("2026-12-07", { dryRun: true }, h.deps);
    assert.equal(r.status, "dry_run");
    assert.deepEqual(h.writes, []);
  });

  it("keeps the old edition when generation keeps failing", async () => {
    const h = harness(["a", "b"], ["a", "b"], { failNewsletter: true });
    const r = await regenerateWeek("2026-12-07", { dryRun: false }, h.deps);
    assert.equal(r.status, "partial_failure");
    assert.deepEqual(h.writes, ["market:2026-12-07"]);
  });

  it("rejects a malformed week", async () => {
    const h = harness(["a"], ["a"]);
    await assert.rejects(regenerateWeek("12/07/2026", { dryRun: true }, h.deps));
  });

  it("regenerate path never touches email or subscribers", () => {
    for (const p of ["src/lib/regenerate-week.ts", "src/app/api/cron/regenerate/route.ts"]) {
      const code = read(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      assert.doesNotMatch(
        code,
        /email|resend|subscriber|newsletter_sends|NEWSLETTER_SEND|canSend|sendIssue/i,
      );
    }
  });

  it("route checks the cron secret before doing anything", () => {
    const src = read("src/app/api/cron/regenerate/route.ts");
    const auth = src.indexOf("if (!isAuthorizedCronRequest(req))");
    assert.ok(auth > 0 && auth < src.indexOf("createCollectStore()"));
  });
});

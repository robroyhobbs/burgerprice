import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { runRosterInsert, selectCohort, type QueryFn } from "./roster-insert.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

function fakeDb(existing: string[]) {
  const slugs = new Set(existing);
  const statements: string[] = [];
  const snapshots = 486;
  const query: QueryFn = async <T extends Record<string, unknown>>(text: string, params?: unknown[]) => {
    statements.push(text.replace(/\s+/g, " ").trim());
    if (/COUNT\(\*\).* FROM cities/.test(text)) return { rows: [{ n: String(slugs.size) }] as unknown as T[] };
    if (/COUNT\(\*\).* FROM bpi_snapshots/.test(text)) return { rows: [{ n: String(snapshots) }] as unknown as T[] };
    if (/^SELECT slug FROM cities/.test(text)) {
      const want = params![0] as string[];
      return { rows: want.filter((s) => slugs.has(s)).map((slug) => ({ slug })) as unknown as T[] };
    }
    if (/^INSERT INTO cities/.test(text)) {
      const out: string[] = [];
      for (let i = 2; i < (params as unknown[]).length; i += 5) {
        const slug = params![i] as string;
        if (!slugs.has(slug)) { slugs.add(slug); out.push(slug); }
      }
      return { rows: out.map((slug) => ({ slug })) as unknown as T[] };
    }
    throw new Error("unexpected statement: " + text);
  };
  return { query, statements, size: () => slugs.size };
}

const OLD = ["austin-tx", "boston-ma", "chicago-il"];

describe("roster insert", () => {
  const cohort = selectCohort("2026-12-14");

  it("selects exactly the ten launch-week cities", () => {
    assert.equal(cohort.length, 10);
    assert.ok(cohort.every((c) => c.launchWeek === "2026-12-14"));
    assert.ok(!cohort.some((c) => OLD.includes(c.slug)));
    assert.throws(() => selectCohort("2030-01-01"));
    assert.throws(() => selectCohort("nope"));
  });

  it("dry run writes nothing and reports what it would insert", async () => {
    const db = fakeDb(OLD);
    const r = await runRosterInsert(db.query, cohort, false);
    assert.equal(r.mode, "dry_run");
    assert.equal(r.would_insert.length, 10);
    assert.equal(r.inserted.length, 0);
    assert.equal(db.size(), 3);
    assert.ok(!db.statements.some((s) => /^INSERT/.test(s)));
  });

  it("apply inserts once; a rerun inserts nothing", async () => {
    const db = fakeDb(OLD);
    const first = await runRosterInsert(db.query, cohort, true);
    assert.equal(first.inserted.length, 10);
    assert.equal(first.after.cities, 13);
    const again = await runRosterInsert(db.query, cohort, true);
    assert.equal(again.inserted.length, 0);
    assert.equal(again.after.cities, 13);
    assert.equal(again.already_present.length, 10);
  });

  it("only ever inserts with ON CONFLICT DO NOTHING; never update/delete", async () => {
    const db = fakeDb(OLD);
    await runRosterInsert(db.query, cohort, true);
    const writes = db.statements.filter((s) => /^(INSERT|UPDATE|DELETE|TRUNCATE|DROP|ALTER)/i.test(s));
    assert.equal(writes.length, 1);
    assert.match(writes[0], /^INSERT INTO cities .* ON CONFLICT \(slug\) DO NOTHING RETURNING slug$/);
    const src = read("src/lib/roster-insert.ts").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(src, /\b(UPDATE|DELETE FROM|TRUNCATE|bpi_snapshots\s*\()/);
  });

  it("route checks the cron secret first and never touches email", () => {
    const src = read("src/app/api/cron/roster-cities/route.ts");
    assert.ok(src.indexOf("isAuthorizedCronRequest(req)") < src.indexOf("@/lib/db"));
    assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\//g, ""), /email|resend|subscriber|NEWSLETTER_SEND/i);
  });
});

/**
 * Decisions for the "Weekly collect backup" workflow, from /api/health JSON
 * (and the collect response). Plain ESM, no dependencies, so the workflow can
 * run it with any Node. Unit-tested in src/lib/backup-decision.test.ts.
 *
 *   node scripts/backup-decision.mjs needs <health.json>
 *   node scripts/backup-decision.mjs verify <health.json>
 *   node scripts/backup-decision.mjs regenerate <collect.json> <health.json>
 * Prints a JSON line; exit 0. The "run"/"ok" field drives the workflow.
 */

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Why the week is not fully printed yet; empty list means it is. */
export function coverageGaps(health) {
  const reasons = [];
  const h = health ?? {};
  const last = h.last_collect ?? {};
  const expected = typeof h.expected_week === "string" ? h.expected_week : null;
  if (h.index_fresh !== true) reasons.push("index_stale");
  const printed = num(h.expected_week_printed_cities);
  const want = num(h.expected_cities);
  const counted = printed !== null && want !== null;
  // With roster counts, coverage is the printed count: a run can report a
  // failed city whose snapshot still landed (or that a later run filled).
  // Without counts (older health), fall back to the last run's failures.
  if (!counted && (num(last.failed_cities) ?? 0) > 0) {
    reasons.push("last_collect_failed_cities");
  }
  const lastWeek = typeof last.week_of === "string" ? last.week_of.slice(0, 10) : null;
  if (expected && lastWeek !== expected) reasons.push("last_collect_not_expected_week");
  if (counted && printed < want) {
    reasons.push(`printed_${printed}_of_${want}`);
  }
  return reasons;
}

/** Should the backup call collect? (force always runs.) */
export function needsBackup(health, force = false) {
  const reasons = coverageGaps(health);
  if (force) reasons.push("forced");
  return { run: reasons.length > 0, reasons };
}

/** After collect: is the week complete? */
export function verifyAfter(health) {
  const reasons = coverageGaps(health);
  return { ok: reasons.length === 0, reasons };
}

/**
 * Collect generates the edition from the cities collected in THAT run (or not
 * at all if that step hit a quota error). If any city was already printed when
 * this run started, the week was assembled across runs and the edition (and
 * market report) are missing or cover fewer cities than the board. Regenerate
 * once the week is complete. Regenerate never sends email.
 */
export function shouldRegenerate(collect, healthAfter) {
  const results = (collect && collect.results) || {};
  const values = Object.values(results);
  const existing = values.filter((v) => v === -1).length;
  const collected = num(collect && collect.cities_collected) ?? 0;
  const week = collect && typeof collect.week_of === "string" ? collect.week_of : null;
  const complete = verifyAfter(healthAfter).ok;
  const split = existing > 0;
  const sameWeek = week !== null && week === (healthAfter && healthAfter.expected_week);
  return {
    run: split && complete && sameWeek,
    week,
    collected,
    existing,
    complete,
  };
}

async function main() {
  const { readFileSync } = await import("node:fs");
  const read = (p) => JSON.parse(readFileSync(p, "utf8"));
  const [cmd, a, b] = process.argv.slice(2);
  let out;
  if (cmd === "needs") out = needsBackup(read(a), process.env.FORCE === "true");
  else if (cmd === "verify") out = verifyAfter(read(a));
  else if (cmd === "regenerate") out = shouldRegenerate(read(a), read(b));
  else throw new Error("usage: needs|verify|regenerate");
  console.log(JSON.stringify(out));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}

/**
 * Insert roster cities into the Cloud SQL `cities` table.
 *
 * Idempotent: INSERT ... ON CONFLICT (slug) DO NOTHING.
 * Existing rows are not updated. This does not write purchasing_power or
 * snapshots. Logic lives in src/lib/roster-insert.ts (shared with
 * POST /api/cron/roster-cities, which is how production runs it).
 *
 * Dry-run is the default and does not open a connection.
 *   npx tsx scripts/insert-roster-cities.ts
 *   npx tsx scripts/insert-roster-cities.ts --launch-week=2026-12-14 --check-db
 *   npx tsx scripts/insert-roster-cities.ts --launch-week=2026-12-14 --apply
 *
 * Applying puts the cities in the table the Monday collector reads. They stay
 * off every public page until their first snapshot (onlyCitiesWithPrints in
 * src/lib/data.ts), so inserting before launch week is safe.
 */

import { type RosterCity } from "../src/lib/city-roster";
import { buildInsert, runRosterInsert, selectCohort } from "../src/lib/roster-insert";

function printPlan(cities: readonly RosterCity[]): void {
  console.log(`Roster cities: ${cities.length}`);
  for (const city of cities) {
    const gate = city.launchWeek ? ` launch ${city.launchWeek}` : " live";
    console.log(`  ${city.slug}  ${city.name}, ${city.state}  ${city.lat},${city.lng}${gate}`);
  }
  console.log("\n" + buildInsert(cities).text);
}

async function main(): Promise<void> {
  const apply = process.argv.includes("--apply") && !process.argv.includes("--dry-run");
  const checkDb = process.argv.includes("--check-db");
  const arg = process.argv.find((a) => a.startsWith("--launch-week="));
  const cohort = selectCohort(arg ? arg.slice("--launch-week=".length) : null);
  printPlan(cohort);

  if (!apply && !checkDb) {
    console.log("\nDry run only. No connection opened, no rows written. Pass --apply to insert.");
    return;
  }

  const { query, closePool } = await import("../src/lib/db");
  try {
    const result = await runRosterInsert(query, cohort, apply);
    console.log("\n" + JSON.stringify(result, null, 2));
  } finally {
    await closePool();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

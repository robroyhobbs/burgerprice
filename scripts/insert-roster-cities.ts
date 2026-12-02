/**
 * Insert roster cities into the Cloud SQL `cities` table.
 *
 * Idempotent: INSERT ... ON CONFLICT (slug) DO NOTHING.
 * Existing rows are not updated. This does not write purchasing_power.
 *
 * Dry-run is the default and does not open a connection.
 *   npx tsx scripts/insert-roster-cities.ts
 *   npx tsx scripts/insert-roster-cities.ts --apply
 *
 * Do not pass --apply until the 2026-12-14 launch. Applying sooner puts the
 * new cities in the table the Monday collector reads.
 */

import { CITY_ROSTER, type RosterCity } from "../src/lib/city-roster";

function buildInsert(cities: readonly RosterCity[]): {
  text: string;
  values: unknown[];
} {
  const values: unknown[] = [];
  const tuples = cities.map((city) => {
    const base = values.length;
    values.push(city.name, city.state, city.slug, city.lat, city.lng);
    return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`;
  });

  return {
    text: `INSERT INTO cities (name, state, slug, lat, lng)
VALUES
  ${tuples.join(",\n  ")}
ON CONFLICT (slug) DO NOTHING
RETURNING slug`,
    values,
  };
}

function printPlan(cities: readonly RosterCity[]): void {
  console.log(`Roster cities: ${cities.length}`);
  for (const city of cities) {
    const gate = city.launchWeek ? ` launch ${city.launchWeek}` : " live";
    console.log(
      `  ${city.slug}  ${city.name}, ${city.state}  ${city.lat},${city.lng}${gate}`,
    );
  }
  const { text } = buildInsert(cities);
  console.log("\n" + text);
}

async function main(): Promise<void> {
  const apply = process.argv.includes("--apply") && !process.argv.includes("--dry-run");
  printPlan(CITY_ROSTER);

  if (!apply) {
    console.log(
      "\nDry run only. No connection was opened and no rows were written. Pass --apply to insert.",
    );
    return;
  }

  const { query, closePool } = await import("../src/lib/db");
  const { text, values } = buildInsert(CITY_ROSTER);
  try {
    const result = await query<{ slug: string }>(text, values);
    const inserted = result.rows.map((row) => row.slug);
    console.log(
      `\nInserted ${inserted.length}: ${inserted.length ? inserted.join(", ") : "(none — every slug already present)"}`,
    );
  } finally {
    await closePool();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

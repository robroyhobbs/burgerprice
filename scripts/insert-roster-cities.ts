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
 * Only insert one launch cohort (existing cities are never even attempted):
 *   npx tsx scripts/insert-roster-cities.ts --launch-week=2026-12-14 --apply
 *
 * Applying puts the cities in the table the Monday collector reads. They stay
 * off every public page until their first snapshot (see onlyCitiesWithPrints
 * in src/lib/data.ts), so inserting before launch week is safe.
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

function selectedCities(): readonly RosterCity[] {
  const arg = process.argv.find((a) => a.startsWith("--launch-week="));
  if (!arg) return CITY_ROSTER;
  const week = arg.slice("--launch-week=".length);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) {
    throw new Error("--launch-week must be YYYY-MM-DD");
  }
  const picked = CITY_ROSTER.filter((city) => city.launchWeek === week);
  if (picked.length === 0) throw new Error(`No roster cities have launchWeek ${week}`);
  return picked;
}

async function counts(
  query: <T extends Record<string, unknown>>(text: string) => Promise<{ rows: T[] }>,
): Promise<{ cities: number; snapshots: number }> {
  const c = await query<{ n: string }>("SELECT COUNT(*)::text AS n FROM cities");
  const s = await query<{ n: string }>("SELECT COUNT(*)::text AS n FROM bpi_snapshots");
  return { cities: Number(c.rows[0].n), snapshots: Number(s.rows[0].n) };
}

async function main(): Promise<void> {
  const apply = process.argv.includes("--apply") && !process.argv.includes("--dry-run");
  const cohort = selectedCities();
  printPlan(cohort);

  if (!apply && process.argv.includes("--check-db")) {
    // Read-only: proves the connection works and shows what --apply would do.
    const { query, closePool } = await import("../src/lib/db");
    try {
      const now = await counts(query);
      console.log(`\nDB now: ${now.cities} cities, ${now.snapshots} snapshots`);
      const slugs = cohort.map((city) => city.slug);
      const have = await query<{ slug: string }>(
        "SELECT slug FROM cities WHERE slug = ANY($1::text[]) ORDER BY slug",
        [slugs],
      );
      const present = new Set(have.rows.map((row) => row.slug));
      const missing = slugs.filter((slug) => !present.has(slug));
      console.log(`Already present (${present.size}): ${[...present].join(", ") || "none"}`);
      console.log(`Would insert (${missing.length}): ${missing.join(", ") || "none"}`);
    } finally {
      await closePool();
    }
  }

  if (!apply) {
    console.log(
      "\nDry run only. No rows were written. Pass --apply to insert.",
    );
    return;
  }

  const { query, closePool } = await import("../src/lib/db");
  const { text, values } = buildInsert(cohort);
  try {
    const before = await counts(query);
    console.log(`\nBefore: ${before.cities} cities, ${before.snapshots} snapshots`);
    const result = await query<{ slug: string }>(text, values);
    const inserted = result.rows.map((row) => row.slug);
    console.log(
      `Inserted ${inserted.length}: ${inserted.length ? inserted.join(", ") : "(none — every slug already present)"}`,
    );
    const after = await counts(query);
    console.log(`After:  ${after.cities} cities, ${after.snapshots} snapshots`);
    if (after.snapshots !== before.snapshots) {
      throw new Error("Snapshot count changed; this script must never write snapshots");
    }
  } finally {
    await closePool();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

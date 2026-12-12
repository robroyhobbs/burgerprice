/**
 * Insert one roster launch cohort into `cities`. Shared by
 * scripts/insert-roster-cities.ts and POST /api/cron/roster-cities.
 *
 * Only ever runs INSERT ... ON CONFLICT (slug) DO NOTHING: existing rows are
 * never updated or deleted, and no other table is written. Cities stay off
 * public pages until their first snapshot (onlyCitiesWithPrints in data.ts).
 */
import { CITY_ROSTER, type RosterCity } from "./city-roster";

export type QueryFn = <T extends Record<string, unknown>>(
  text: string,
  params?: unknown[],
) => Promise<{ rows: T[] }>;

export const WEEK_RE = /^\d{4}-\d{2}-\d{2}$/;

export function selectCohort(launchWeek: string | null): readonly RosterCity[] {
  if (launchWeek == null) return CITY_ROSTER;
  if (!WEEK_RE.test(launchWeek)) throw new Error("launch_week must be YYYY-MM-DD");
  const picked = CITY_ROSTER.filter((city) => city.launchWeek === launchWeek);
  if (picked.length === 0) throw new Error(`No roster cities have launchWeek ${launchWeek}`);
  return picked;
}

export function buildInsert(cities: readonly RosterCity[]): {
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

export type Counts = { cities: number; snapshots: number };

export async function countRows(query: QueryFn): Promise<Counts> {
  const c = await query<{ n: string }>("SELECT COUNT(*)::text AS n FROM cities");
  const s = await query<{ n: string }>("SELECT COUNT(*)::text AS n FROM bpi_snapshots");
  return { cities: Number(c.rows[0].n), snapshots: Number(s.rows[0].n) };
}

export type RosterInsertResult = {
  mode: "dry_run" | "apply";
  cohort: string[];
  before: Counts;
  already_present: string[];
  would_insert: string[];
  inserted: string[];
  after: Counts;
};

export async function runRosterInsert(
  query: QueryFn,
  cohort: readonly RosterCity[],
  apply: boolean,
): Promise<RosterInsertResult> {
  const slugs = cohort.map((city) => city.slug);
  const before = await countRows(query);
  const have = await query<{ slug: string }>(
    "SELECT slug FROM cities WHERE slug = ANY($1::text[]) ORDER BY slug",
    [slugs],
  );
  const present = new Set(have.rows.map((row) => row.slug));
  const already = slugs.filter((slug) => present.has(slug));
  const missing = slugs.filter((slug) => !present.has(slug));

  let inserted: string[] = [];
  if (apply) {
    const { text, values } = buildInsert(cohort);
    const res = await query<{ slug: string }>(text, values);
    inserted = res.rows.map((row) => row.slug);
  }
  const after = await countRows(query);
  if (after.snapshots !== before.snapshots) {
    throw new Error("Snapshot count changed; roster insert must never write snapshots");
  }
  return {
    mode: apply ? "apply" : "dry_run",
    cohort: slugs,
    before,
    already_present: already,
    would_insert: missing,
    inserted,
    after,
  };
}

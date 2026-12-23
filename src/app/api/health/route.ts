import { NextResponse } from "next/server";
import { resolveDataMode, isDatabaseRequired } from "@/lib/mode";
import { getExpectedIndexWeek, getIndexFreshness } from "@/lib/week";
import { liveCitiesForWeek } from "@/lib/city-roster";

export async function GET() {
  const mode = resolveDataMode();
  const databaseRequired = isDatabaseRequired();

  let dbStatus: "connected" | "disconnected" | "error" = "disconnected";
  let citiesCount = 0;
  let snapshotsCount = 0;
  let latestWeek: string | null = null;
  let effectiveMode = mode;
  let databaseError: string | undefined;
  let lastCollect: unknown = undefined;
  // Additive coverage fields for the backup collect (existing fields unchanged).
  const now = new Date();
  const expectedWeek = getExpectedIndexWeek(now);
  let printedCities: number | null = null;
  let expectedWeekPrintedCities: number | null = null;
  let expectedCities: number | null = null;
  let expectedCitySlugs: string[] | null = null;

  if (mode === "database") {
    try {
      const { query } = await import("@/lib/db");
      const [citiesRes, snapshotsRes, latestRes] = await Promise.all([
        query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM cities`),
        query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM bpi_snapshots`,
        ),
        query<{ latest_week: string | null }>(
          `SELECT MAX(week_of)::text AS latest_week FROM bpi_snapshots`,
        ),
      ]);
      citiesCount = Number(citiesRes.rows[0]?.count ?? 0);
      snapshotsCount = Number(snapshotsRes.rows[0]?.count ?? 0);
      latestWeek = latestRes.rows[0]?.latest_week ?? null;
      const [printedRes, expectedPrintedRes, slugsRes] = await Promise.all([
        query<{ count: string }>(
          `SELECT COUNT(DISTINCT city_id)::text AS count FROM bpi_snapshots
            WHERE week_of = (SELECT MAX(week_of) FROM bpi_snapshots)`,
        ),
        query<{ count: string }>(
          `SELECT COUNT(DISTINCT city_id)::text AS count FROM bpi_snapshots
            WHERE week_of = $1::date`,
          [expectedWeek],
        ),
        query<{ slug: string }>(`SELECT slug FROM cities`),
      ]);
      printedCities = Number(printedRes.rows[0]?.count ?? 0);
      expectedWeekPrintedCities = Number(expectedPrintedRes.rows[0]?.count ?? 0);
      const live = liveCitiesForWeek(slugsRes.rows, expectedWeek);
      expectedCities = live.length;
      expectedCitySlugs = live.map((row) => row.slug);
      dbStatus = "connected";
      effectiveMode = "database";
      const { getLastCollectRun } = await import("@/lib/collect-runs");
      lastCollect = await getLastCollectRun();
    } catch (err) {
      console.error("Health check Postgres error:", err);
      dbStatus = "error";
      databaseError = err instanceof Error ? err.message : "unknown";
      // Keep mode=database so smoke checks can detect a broken DB path
      effectiveMode = "database";
    }
  } else if (mode === "supabase") {
    try {
      const { supabase } = await import("@/lib/supabase");

      const { count: cCount } = await supabase
        .from("cities")
        .select("*", { count: "exact", head: true });
      citiesCount = cCount ?? 0;

      const { count: sCount } = await supabase
        .from("bpi_snapshots")
        .select("*", { count: "exact", head: true });
      snapshotsCount = sCount ?? 0;

      const { data: latestRows } = await supabase
        .from("bpi_snapshots")
        .select("week_of")
        .order("week_of", { ascending: false })
        .limit(1);
      latestWeek = latestRows?.[0]?.week_of
        ? String(latestRows[0].week_of)
        : null;

      dbStatus = "connected";
    } catch {
      dbStatus = "error";
    }
  }

  return NextResponse.json({
    status: "ok",
    app: "burger-price-index",
    database: dbStatus,
    ...(databaseError !== undefined ? { database_error: databaseError } : {}),
    mode: effectiveMode,
    database_required: databaseRequired,
    cities: citiesCount,
    snapshots_count: snapshotsCount,
    latest_week: latestWeek,
    // Additive freshness signal for the weekly index; status stays "ok" so existing smoke checks don't flip.
    ...getIndexFreshness(latestWeek, now),
    // Cities with a snapshot for latest_week / for expected_week, and how many
    // cities should print for expected_week (roster launchWeek on or before it).
    ...(printedCities !== null ? { printed_cities: printedCities } : {}),
    ...(expectedWeekPrintedCities !== null
      ? { expected_week_printed_cities: expectedWeekPrintedCities }
      : {}),
    ...(expectedCities !== null ? { expected_cities: expectedCities } : {}),
    ...(expectedCitySlugs !== null ? { expected_city_slugs: expectedCitySlugs } : {}),
    ...(lastCollect !== undefined ? { last_collect: lastCollect } : {}),
    timestamp: new Date().toISOString(),
  });
}

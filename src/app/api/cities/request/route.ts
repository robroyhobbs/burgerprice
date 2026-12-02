import { NextRequest, NextResponse } from "next/server";
import { resolveDataMode } from "@/lib/mode";

const UNAVAILABLE =
  "City requests aren't available on this database yet.";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "city and state are required" },
      { status: 400 },
    );
  }

  const record = body as { city?: unknown; state?: unknown };
  const city = typeof record.city === "string" ? record.city.trim() : "";
  const state = typeof record.state === "string" ? record.state.trim() : "";

  if (!city || !state) {
    return NextResponse.json(
      { error: "city and state are required" },
      { status: 400 },
    );
  }

  const mode = resolveDataMode();
  if (mode === "database") return submitCloudSqlRequest(city, state);
  if (mode === "seed") {
    return NextResponse.json(
      {
        error:
          "City requests need a database. This environment is not connected to Cloud SQL or Supabase.",
      },
      { status: 503 },
    );
  }
  return submitSupabaseRequest(city, state);
}

/**
 * Cloud SQL (prod). Reads cities, then city_requests when that table exists.
 * Does not create the table. A missing table is a clear 503, not a crash
 * from the Supabase admin client.
 */
async function submitCloudSqlRequest(city: string, state: string) {
  try {
    const { query } = await import("@/lib/db");

    const tracked = await query<{ id: string }>(
      `SELECT id::text AS id FROM cities
        WHERE lower(name) = lower($1) AND lower(state) = lower($2)
        LIMIT 1`,
      [city, state],
    );
    if (tracked.rows.length > 0) {
      return NextResponse.json({ requestCount: 0, isTracked: true });
    }

    const table = await query<{ present: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
          WHERE table_schema = 'public' AND table_name = 'city_requests'
       ) AS present`,
    );
    if (!table.rows[0]?.present) {
      return NextResponse.json({ error: UNAVAILABLE }, { status: 503 });
    }

    const upsert = await query<{ request_count: number }>(
      `INSERT INTO city_requests (city, state, request_count)
       VALUES ($1, $2, 1)
       ON CONFLICT (city, state)
       DO UPDATE SET
         request_count = city_requests.request_count + 1,
         updated_at = now()
       RETURNING request_count`,
      [city, state],
    );
    const requestCount = Number(upsert.rows[0]?.request_count ?? 1);
    return NextResponse.json({
      requestCount: Number.isFinite(requestCount) ? requestCount : 1,
      isTracked: false,
    });
  } catch (err) {
    console.error("city request Cloud SQL error:", err);
    const message = err instanceof Error ? err.message : "";
    if (/city_requests|42P01|does not exist/i.test(message)) {
      return NextResponse.json({ error: UNAVAILABLE }, { status: 503 });
    }
    return NextResponse.json(
      { error: "Failed to submit request" },
      { status: 500 },
    );
  }
}

async function submitSupabaseRequest(city: string, state: string) {
  try {
    const { supabaseAdmin: supabase } = await import("@/lib/supabase-admin");

    const { data: existingCity } = await supabase
      .from("cities")
      .select("id")
      .ilike("name", city)
      .ilike("state", state)
      .maybeSingle();

    if (existingCity) {
      return NextResponse.json({ requestCount: 0, isTracked: true });
    }

    const { data, error } = await supabase.rpc("upsert_city_request", {
      p_city: city,
      p_state: state,
    });

    if (error) {
      const { error: insertError } = await supabase
        .from("city_requests")
        .insert({ city, state, request_count: 1 });

      if (insertError?.code === "23505") {
        const { data: existing } = await supabase
          .from("city_requests")
          .select("id, request_count")
          .eq("city", city)
          .eq("state", state)
          .maybeSingle();

        if (existing) {
          const newCount = existing.request_count + 1;
          await supabase
            .from("city_requests")
            .update({
              request_count: newCount,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existing.id);

          return NextResponse.json({
            requestCount: newCount,
            isTracked: false,
          });
        }
      }

      if (insertError && insertError.code !== "23505") {
        return NextResponse.json(
          { error: "Failed to submit request" },
          { status: 500 },
        );
      }

      return NextResponse.json({ requestCount: 1, isTracked: false });
    }

    return NextResponse.json({
      requestCount: typeof data === "number" ? data : 1,
      isTracked: false,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (/Missing Supabase admin/i.test(message)) {
      return NextResponse.json(
        {
          error:
            "City requests need Supabase admin credentials, or Cloud SQL with a city_requests table.",
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: "Failed to submit request" },
      { status: 500 },
    );
  }
}

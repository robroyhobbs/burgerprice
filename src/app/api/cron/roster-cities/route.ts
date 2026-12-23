import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { runRosterInsert, selectCohort } from "@/lib/roster-insert";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * POST /api/cron/roster-cities?launch_week=YYYY-MM-DD[&apply=1]
 * Cron-secret only. Inserts that launch cohort into `cities` (idempotent,
 * insert-only). Dry run unless apply=1. Never writes snapshots, never sends
 * email.
 */
export async function POST(req: NextRequest) {
  if (!isAuthorizedCronRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const params = req.nextUrl.searchParams;
  const week = params.get("launch_week")?.trim() ?? "";
  const apply = ["1", "true"].includes(params.get("apply") ?? "");
  try {
    const cohort = selectCohort(week || "invalid");
    const { query } = await import("@/lib/db");
    const result = await runRosterInsert(query, cohort, apply);
    if (result.inserted.length > 0) {
      revalidatePath("/");
      revalidatePath("/cities");
    }
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message.slice(0, 300) : "failed" },
      { status: 400 },
    );
  }
}

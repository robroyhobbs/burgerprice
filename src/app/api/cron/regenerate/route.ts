import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { generateMarketReport, generateNewsletter } from "@/lib/deepseek";
import { createCollectStore } from "@/lib/collect-store";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { regenerateWeek, WEEK_RE } from "@/lib/regenerate-week";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

/**
 * POST /api/cron/regenerate?week=YYYY-MM-DD[&dry_run=1][&allow_partial=1]
 * Cron-secret only. Rebuilds one week's newsletter edition and market report
 * from stored snapshots. Never sends email and never touches subscribers.
 */
export async function POST(req: NextRequest) {
  if (!isAuthorizedCronRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const params = req.nextUrl.searchParams;
  const week = params.get("week")?.trim() ?? "";
  if (!WEEK_RE.test(week)) {
    return NextResponse.json({ error: "week=YYYY-MM-DD is required" }, { status: 400 });
  }
  const flag = (k: string) => ["1", "true"].includes(params.get(k) ?? "");

  try {
    const store = await createCollectStore();
    const result = await regenerateWeek(
      week,
      { dryRun: flag("dry_run"), allowPartial: flag("allow_partial") },
      { store, generateMarketReport, generateNewsletter },
    );
    if (result.market_report === "regenerated" || result.newsletter === "regenerated") {
      revalidatePath("/");
      revalidatePath("/newsletter");
      revalidatePath(`/newsletter/${week}`);
      revalidatePath("/feed.xml");
    }
    const status =
      result.status === "incomplete" ? 409 : result.status === "partial_failure" ? 502 : 200;
    return NextResponse.json(result, { status });
  } catch (err) {
    return NextResponse.json(
      { error: "Regenerate failed", detail: err instanceof Error ? err.message.slice(0, 300) : "unknown" },
      { status: 500 },
    );
  }
}

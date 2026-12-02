import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { runConfirmBacklog, runWeeklySend } from "@/lib/newsletter-mailer";
import { parseTestKind, runTestSend } from "@/lib/newsletter-test-send";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

/**
 * POST /api/cron/newsletter?job=issue|confirm|all[&dry_run=1]
 * POST /api/cron/newsletter?test_to=<email>[&kind=issue|confirm|both]
 *
 * CRON_SECRET auth. Scheduled jobs mail nothing unless NEWSLETTER_SEND_ENABLED=true
 * and RESEND_API_KEY is set. test_to mails only that one address, even while the
 * send switch is off, and does not read or write subscriber or send rows.
 * It still requires the cron secret, a Resend key, and NEWSLETTER_POSTAL_ADDRESS.
 * dry_run is ignored for test_to: a test sends.
 */
export async function POST(req: NextRequest) {
  if (!isAuthorizedCronRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const testTo = req.nextUrl.searchParams.get("test_to")?.trim() ?? "";
  if (testTo) {
    const kind = parseTestKind(req.nextUrl.searchParams.get("kind"));
    if (!kind) {
      return NextResponse.json(
        { error: "kind must be issue, confirm, or both" },
        { status: 400 },
      );
    }
    try {
      const result = await runTestSend({ to: testTo, kind });
      return NextResponse.json(result.body, { status: result.httpStatus });
    } catch (err) {
      console.error("cron/newsletter test send failed:", err);
      return NextResponse.json({ error: "newsletter test send failed" }, { status: 500 });
    }
  }

  const job = req.nextUrl.searchParams.get("job") ?? "all";
  const dryRun = ["1", "true"].includes(req.nextUrl.searchParams.get("dry_run") ?? "");
  if (!["issue", "confirm", "all"].includes(job)) {
    return NextResponse.json({ error: "job must be issue, confirm, or all" }, { status: 400 });
  }
  try {
    const results = [];
    if (job === "confirm" || job === "all") results.push(await runConfirmBacklog({ dryRun }));
    if (job === "issue" || job === "all") results.push(await runWeeklySend({ dryRun }));
    return NextResponse.json({ status: "ok", results });
  } catch (err) {
    console.error("cron/newsletter failed:", err);
    return NextResponse.json({ error: "newsletter job failed" }, { status: 500 });
  }
}

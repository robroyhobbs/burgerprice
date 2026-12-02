import { NextRequest, NextResponse } from "next/server";
import { confirmPost } from "@/lib/confirm-flow";

export const dynamic = "force-dynamic";

/**
 * POST /api/confirm
 * Activates a double opt-in. The link in the email is GET /confirm, which only
 * renders a button — scanners prefetch GETs. This POST is that button.
 * GET here never activates; it forwards to the button page.
 */
export async function POST(req: NextRequest) {
  let token = req.nextUrl.searchParams.get("token") ?? "";
  const isForm = (req.headers.get("content-type") ?? "").includes(
    "application/x-www-form-urlencoded",
  );
  if (!token && isForm) {
    const form = await req.formData().catch(() => null);
    token = String(form?.get("token") ?? "");
  }
  const fromBrowserForm = isForm && (req.headers.get("accept") ?? "").includes("text/html");
  try {
    const { email } = await confirmPost(token);
    if (fromBrowserForm) {
      // Relative Location: behind Cloud Run, req origin can be the internal host.
      return new NextResponse(null, {
        status: 303,
        headers: { Location: `/confirm?done=${email ? "1" : "0"}` },
      });
    }
    return email
      ? NextResponse.json({ status: "ok" })
      : NextResponse.json({ error: "Unknown or expired link." }, { status: 404 });
  } catch (err) {
    console.error("confirm failed:", err);
    if (fromBrowserForm) {
      return new NextResponse(null, {
        status: 303,
        headers: { Location: "/confirm?done=error" },
      });
    }
    return NextResponse.json({ error: "Please try again." }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token");
  const qs = token ? `?token=${encodeURIComponent(token)}` : "";
  return new NextResponse(null, { status: 303, headers: { Location: `/confirm${qs}` } });
}

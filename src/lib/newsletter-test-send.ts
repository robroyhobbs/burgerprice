import { getAllCities } from "./data";
import {
  MISSING_POSTAL_REASON,
  newsletterConfig,
  sendEmail,
  type OutboundEmail,
  type SendResult,
} from "./email/provider";
import { renderConfirmEmail, renderIssueEmail } from "./email/templates";
import { getLatestNewsletter } from "./newsletter-data";
import { buildWeekSameStoreReads, type TapeSameStoreRead } from "./same-store";
import { normalizeEmail } from "./subscribers";
import type { NewsletterEdition } from "./types";

export type TestSendKind = "issue" | "confirm" | "both";

export interface TestSendResult {
  httpStatus: number;
  body: Record<string, unknown>;
}

export interface TestSendDeps {
  send: (
    msg: OutboundEmail,
    opts?: { allowWhenDisabled?: boolean },
  ) => Promise<SendResult>;
  loadIssue: () => Promise<NewsletterEdition | null>;
  loadSameStore: (
    week: string,
  ) => Promise<Record<string, TapeSameStoreRead> | undefined>;
  now: () => number;
}

/** Absent or blank means both. Anything else must be issue, confirm, or both. */
export function parseTestKind(raw: string | null): TestSendKind | null {
  if (raw == null || raw.trim() === "") return "both";
  if (raw === "issue" || raw === "confirm" || raw === "both") return raw;
  return null;
}

/** Looks like a real token, matches nobody, so the preview link cannot opt anyone in. */
const SAMPLE_TOKEN = "bpi-test-preview-token";

function sampleUnsubscribeUrl(): string {
  return `${newsletterConfig().baseUrl}/unsubscribe?token=${SAMPLE_TOKEN}`;
}
function sampleConfirmUrl(): string {
  return `${newsletterConfig().baseUrl}/confirm?token=${SAMPLE_TOKEN}`;
}

function listHeaders(): Record<string, string> {
  const oneClick = `${newsletterConfig().baseUrl}/api/unsubscribe?token=${SAMPLE_TOKEN}`;
  return {
    "List-Unsubscribe": `<${oneClick}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

async function defaultSameStore(
  week: string,
): Promise<Record<string, TapeSameStoreRead> | undefined> {
  try {
    const cities = await getAllCities();
    return Object.fromEntries(buildWeekSameStoreReads(cities, week));
  } catch (err) {
    console.error("newsletter test send: same-store reads unavailable:", err);
    return undefined;
  }
}

function blocked(reason: string): TestSendResult {
  return { httpStatus: 400, body: { job: "test", status: "blocked", reason } };
}

/**
 * Render the latest issue and/or a sample confirm, and mail them to one address.
 * Does not read or write subscriber rows or send rows. Allowed while the send
 * switch is off, as long as a Resend key and a postal address are configured.
 * Idempotency keys include a timestamp so a second test is a second email.
 */
export async function runTestSend(
  opts: { to: string; kind: TestSendKind },
  deps?: Partial<TestSendDeps>,
): Promise<TestSendResult> {
  const email = normalizeEmail(opts.to);
  if (!email) {
    return blocked("test_to must be one email address");
  }
  const c = newsletterConfig();
  if (!c.postalAddress) return blocked(MISSING_POSTAL_REASON);
  if (!c.apiKey) return blocked("RESEND_API_KEY not set");

  const send = deps?.send ?? ((msg, o) => sendEmail(msg, o));
  const loadIssue = deps?.loadIssue ?? getLatestNewsletter;
  const loadSameStore = deps?.loadSameStore ?? defaultSameStore;
  const stamp = String((deps?.now ?? Date.now)());
  const sendOpts = { allowWhenDisabled: true as const };

  type Part = {
    kind: "issue" | "confirm";
    status: "sent" | "failed" | "no_issue";
    id?: string | null;
    error?: string;
  };
  const results: Part[] = [];

  if (opts.kind === "issue" || opts.kind === "both") {
    const edition = await loadIssue();
    if (!edition) {
      results.push({ kind: "issue", status: "no_issue" });
    } else {
      const week = edition.week_of.slice(0, 10);
      const sameStore = await loadSameStore(week);
      const rendered = renderIssueEmail({
        edition,
        baseUrl: c.baseUrl,
        unsubscribeUrl: sampleUnsubscribeUrl(),
        postalAddress: c.postalAddress,
        sameStore,
      });
      const res = await send(
        {
          to: email,
          ...rendered,
          headers: listHeaders(),
          idempotencyKey: `bpi-test-issue-${stamp}`,
          tags: [
            { name: "kind", value: "test-issue" },
            { name: "week", value: week },
          ],
        },
        sendOpts,
      );
      results.push(
        res.ok
          ? { kind: "issue", status: "sent", id: res.id }
          : { kind: "issue", status: "failed", error: res.error },
      );
    }
  }

  if (opts.kind === "confirm" || opts.kind === "both") {
    const rendered = renderConfirmEmail({
      confirmUrl: sampleConfirmUrl(),
      unsubscribeUrl: sampleUnsubscribeUrl(),
      postalAddress: c.postalAddress,
    });
    const res = await send(
      {
        to: email,
        ...rendered,
        headers: listHeaders(),
        idempotencyKey: `bpi-test-confirm-${stamp}`,
        tags: [{ name: "kind", value: "test-confirm" }],
      },
      sendOpts,
    );
    results.push(
      res.ok
        ? { kind: "confirm", status: "sent", id: res.id }
        : { kind: "confirm", status: "failed", error: res.error },
    );
  }

  const failed = results.some((r) => r.status === "failed");
  const missing = results.some((r) => r.status === "no_issue");
  const httpStatus = failed ? 502 : missing ? 409 : 200;
  const status = results.every((r) => r.status === "sent")
    ? "sent"
    : missing && results.length === 1
      ? "no_issue"
      : "partial";

  return {
    httpStatus,
    body: {
      job: "test",
      status,
      to: email,
      kind: opts.kind,
      enabled: c.enabled,
      results,
    },
  };
}

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { isAuthorizedCronRequest } from "./cron-auth.ts";
import type { NewsletterEdition } from "./types.ts";

register(new URL("./ts-resolve-hook.mjs", import.meta.url));

const { buildResendBody, MISSING_POSTAL_REASON, newsletterConfig } = await import(
  "./email/provider.ts"
);
const { renderConfirmEmail, renderIssueEmail } = await import("./email/templates.ts");
const { runConfirmBacklog, sendConfirmation } = await import("./newsletter-mailer.ts");
const { parseTestKind, runTestSend } = await import("./newsletter-test-send.ts");
const { confirmGetState, confirmPost, CONFIRM_BUTTON_LABEL } = await import(
  "./confirm-flow.ts"
);

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const EDITION: NewsletterEdition = {
  id: "1",
  week_of: "2026-11-30",
  headline: "Beef is a mood",
  created_at: "2026-11-30T12:00:00Z",
  sections: {
    headline: "Beef is a mood",
    marketOverview: "The basket held.",
    theTape: [],
    citySpotlight: { city: "Austin", narrative: "Still the cheap seat." },
    burgerOfTheWeek: {
      restaurant: "Wendy's",
      burger: "Baconator",
      city: "Austin",
      price: 8.5,
      review: "A monument to excess.",
    },
    theSpread: {
      cheapest: { restaurant: "A", city: "Austin", price: 5 },
      mostExpensive: { restaurant: "B", city: "New York", price: 22 },
      commentary: "Wide.",
    },
    analystsCorner: { title: "Notes", essay: "Hold the line." },
  },
};

const POSTAL = "PO Box 1, Austin, TX 78701";
const STAMP = 1_700_000_000_000;

async function withEnv(
  patch: Record<string, string | undefined>,
  fn: () => Promise<void> | void,
) {
  const prev = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(patch)) {
    prev.set(key, process.env[key]);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    await fn();
  } finally {
    for (const [key, value] of prev) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

function sender() {
  const calls: {
    to: string;
    idempotencyKey?: string;
    opts?: { allowWhenDisabled?: boolean };
    text: string;
    subject: string;
  }[] = [];
  return {
    calls,
    send: async (
      msg: { to: string; idempotencyKey?: string; text: string; subject: string },
      opts?: { allowWhenDisabled?: boolean },
    ) => {
      calls.push({
        to: msg.to,
        idempotencyKey: msg.idempotencyKey,
        opts,
        text: msg.text,
        subject: msg.subject,
      });
      return { ok: true as const, id: `email_${calls.length}` };
    },
  };
}

describe("newsletter send path", { concurrency: 1 }, () => {
  it("defaults the per-run cap to 45", async () => {
    await withEnv({ NEWSLETTER_MAX_PER_RUN: undefined }, () => {
      assert.equal(newsletterConfig().maxPerRun, 45);
    });
  });

  it("sets Reply-To via reply_to only when NEWSLETTER_REPLY_TO is set", async () => {
    const msg = {
      to: "ada@burgerprice.com",
      subject: "BPI",
      html: "<p>hi</p>",
      text: "hi",
    };
    await withEnv(
      {
        NEWSLETTER_REPLY_TO: "desk@burgerprice.com",
        NEWSLETTER_FROM: "Burger Price Index <news@burgerprice.com>",
      },
      () => {
        const body = buildResendBody(msg);
        assert.equal(body.reply_to, "desk@burgerprice.com");
        assert.equal(body.from, "Burger Price Index <news@burgerprice.com>");
        assert.equal(body.headers, undefined);
      },
    );
    await withEnv({ NEWSLETTER_REPLY_TO: undefined, NEWSLETTER_FROM: undefined }, () => {
      const body = buildResendBody(msg);
      assert.equal("reply_to" in body, false);
      assert.equal(body.from, "Burger Price Index <newsletter@burgerprice.com>");
    });
  });

  it("puts the postal address and an unsubscribe line in the confirm plain text", () => {
    const email = renderConfirmEmail({
      confirmUrl: "https://burgerprice.com/confirm?token=abc",
      unsubscribeUrl: "https://burgerprice.com/unsubscribe?token=abc",
      postalAddress: POSTAL,
    });
    assert.match(email.text, /PO Box 1, Austin, TX 78701/);
    assert.match(email.text, /Unsubscribe: https:\/\/burgerprice.com\/unsubscribe\?token=abc/);
    assert.match(email.text, /Ignore this email/);
    assert.match(email.html, /Unsubscribe anytime/);
    assert.doesNotMatch(email.html, /in one click/i);
    assert.doesNotMatch(email.text, /in one click/i);
  });

  it("drops the 'in one click' footer from the issue", () => {
    const email = renderIssueEmail({
      edition: EDITION,
      baseUrl: "https://burgerprice.com",
      unsubscribeUrl: "https://burgerprice.com/unsubscribe?token=abc",
      postalAddress: POSTAL,
    });
    assert.match(email.html, /Unsubscribe anytime/);
    assert.doesNotMatch(email.html, /in one click/i);
    assert.match(email.html, /PO Box 1, Austin, TX 78701/);
  });

  it("blocks a confirm send when the postal address is empty", async () => {
    await withEnv(
      {
        NEWSLETTER_SEND_ENABLED: "true",
        RESEND_API_KEY: "re_test",
        NEWSLETTER_POSTAL_ADDRESS: "",
        DATABASE_URL: undefined,
      },
      async () => {
        const status = await sendConfirmation({
          id: "1",
          email: "ada@burgerprice.com",
          unsubscribe_token: "abcdefghijklmnopqrst",
          confirm_token: "abcdefghijklmnopqrst",
        });
        assert.equal(status, "blocked");
        const backlog = await runConfirmBacklog({ dryRun: false });
        assert.equal(backlog.status, "blocked");
        assert.equal(backlog.reason, MISSING_POSTAL_REASON);
      },
    );
  });

  it("refuses a test send without a postal address or an API key, and does not send", async () => {
    const { calls, send } = sender();
    let loaded = 0;
    await withEnv(
      {
        NEWSLETTER_SEND_ENABLED: "false",
        RESEND_API_KEY: "re_test",
        NEWSLETTER_POSTAL_ADDRESS: "",
        DATABASE_URL: undefined,
      },
      async () => {
        const refused = await runTestSend(
          { to: "Ada@Burgerprice.com", kind: "both" },
          {
            send,
            loadIssue: async () => {
              loaded++;
              return EDITION;
            },
            now: () => STAMP,
          },
        );
        assert.equal(refused.httpStatus, 400);
        assert.equal(refused.body.reason, MISSING_POSTAL_REASON);
        assert.equal(calls.length, 0);
        assert.equal(loaded, 0);

        process.env.NEWSLETTER_POSTAL_ADDRESS = POSTAL;
        delete process.env.RESEND_API_KEY;
        const noKey = await runTestSend(
          { to: "ada@burgerprice.com", kind: "confirm" },
          { send, now: () => STAMP },
        );
        assert.equal(noKey.httpStatus, 400);
        assert.equal(noKey.body.reason, "RESEND_API_KEY not set");
        assert.equal(calls.length, 0);
      },
    );
  });

  it("refuses a test send that is not a single email address", async () => {
    await withEnv(
      {
        RESEND_API_KEY: "re_test",
        NEWSLETTER_POSTAL_ADDRESS: POSTAL,
        NEWSLETTER_SEND_ENABLED: "false",
      },
      async () => {
        const { calls, send } = sender();
        const bad = await runTestSend(
          { to: "not an email", kind: "confirm" },
          { send, now: () => STAMP },
        );
        assert.equal(bad.httpStatus, 400);
        assert.equal(calls.length, 0);
        assert.equal(parseTestKind("nope"), null);
        assert.equal(parseTestKind(null), "both");
        assert.equal(parseTestKind("issue"), "issue");
      },
    );
  });

  it("sends only to the test address while the send switch is off", async () => {
    const { calls, send } = sender();
    await withEnv(
      {
        NEWSLETTER_SEND_ENABLED: "false",
        RESEND_API_KEY: "re_test",
        NEWSLETTER_POSTAL_ADDRESS: POSTAL,
        NEXT_PUBLIC_BASE_URL: "https://burgerprice.com",
        DATABASE_URL: undefined,
      },
      async () => {
        const result = await runTestSend(
          { to: "Ada@Burgerprice.com", kind: "both" },
          {
            send,
            loadIssue: async () => EDITION,
            loadSameStore: async () => undefined,
            now: () => STAMP,
          },
        );
        assert.equal(result.httpStatus, 200);
        assert.equal(result.body.status, "sent");
        assert.equal(result.body.to, "ada@burgerprice.com");
        assert.equal(result.body.enabled, false);
        assert.equal(calls.length, 2);
        assert.deepEqual(
          calls.map((c) => c.to),
          ["ada@burgerprice.com", "ada@burgerprice.com"],
        );
        assert.deepEqual(
          calls.map((c) => c.idempotencyKey),
          [`bpi-test-issue-${STAMP}`, `bpi-test-confirm-${STAMP}`],
        );
        assert.ok(calls.every((c) => c.opts?.allowWhenDisabled === true));
        const confirm = calls[1];
        assert.match(confirm.text, /PO Box 1, Austin, TX 78701/);
        assert.match(confirm.text, /Unsubscribe:/);
        assert.match(confirm.text, /Ignore this email/);
      },
    );
  });

  it("a confirm-only test does not load the issue", async () => {
    const { calls, send } = sender();
    let loaded = 0;
    await withEnv(
      {
        NEWSLETTER_SEND_ENABLED: "false",
        RESEND_API_KEY: "re_test",
        NEWSLETTER_POSTAL_ADDRESS: POSTAL,
      },
      async () => {
        const result = await runTestSend(
          { to: "ada@burgerprice.com", kind: "confirm" },
          {
            send,
            loadIssue: async () => {
              loaded++;
              return EDITION;
            },
            now: () => STAMP,
          },
        );
        assert.equal(result.httpStatus, 200);
        assert.equal(loaded, 0);
        assert.equal(calls.length, 1);
        assert.match(calls[0].subject, /Confirm your seat/);
      },
    );
  });

  it("does not mail when the latest issue is missing", async () => {
    const { calls, send } = sender();
    await withEnv(
      {
        NEWSLETTER_SEND_ENABLED: "false",
        RESEND_API_KEY: "re_test",
        NEWSLETTER_POSTAL_ADDRESS: POSTAL,
      },
      async () => {
        const result = await runTestSend(
          { to: "ada@burgerprice.com", kind: "issue" },
          { send, loadIssue: async () => null, now: () => STAMP },
        );
        assert.equal(result.httpStatus, 409);
        assert.equal(result.body.status, "no_issue");
        assert.equal(calls.length, 0);
      },
    );
  });

  it("test-send source does not touch subscriber or send rows", () => {
    const src = read("src/lib/newsletter-test-send.ts");
    assert.doesNotMatch(
      src,
      /listPendingNeedingConfirm|listActiveUnsentForWeek|claimConfirmSend|claimIssueSend|recordIssueSend|countSubscribers|ensureNewsletterTables|confirmByToken|unsubscribeByToken|newsletter_subscribers|newsletter_sends/,
    );
  });

  it("refuses a test send with no cron secret, before any send", () => {
    const route = read("src/app/api/cron/newsletter/route.ts");
    const auth = route.indexOf("if (!isAuthorizedCronRequest(req))");
    const testSend = route.indexOf("runTestSend(");
    const weekly = route.indexOf("runWeeklySend(");
    assert.ok(auth !== -1 && auth < testSend, "cron secret is checked before a test send");
    assert.ok(testSend < weekly, "a test send returns before the subscriber jobs");
    assert.match(route, /test_to/);
    assert.match(route, /parseTestKind/);

    const secret = "cron-secret-for-test";
    const url = "https://burgerprice.com/api/cron/newsletter?test_to=ada@burgerprice.com";
    const prev = process.env.CRON_SECRET;
    process.env.CRON_SECRET = secret;
    try {
      assert.equal(isAuthorizedCronRequest(new Request(url, { method: "POST" })), false);
      assert.equal(
        isAuthorizedCronRequest(
          new Request(url, { method: "POST", headers: { "x-cron-secret": "wrong" } }),
        ),
        false,
      );
      assert.equal(
        isAuthorizedCronRequest(
          new Request(url, { method: "POST", headers: { "x-cron-secret": secret } }),
        ),
        true,
      );
    } finally {
      if (prev === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prev;
    }
    delete process.env.CRON_SECRET;
    assert.equal(isAuthorizedCronRequest(new Request(url, { method: "POST" })), false);
    if (prev !== undefined) process.env.CRON_SECRET = prev;
  });

  it("GET /confirm shows the button and does not activate", async () => {
    const page = read("src/app/confirm/page.tsx");
    assert.match(page, /Confirm subscription/);
    assert.match(page, /method="post"/);
    assert.match(page, /action="\/api\/confirm"/);
    assert.doesNotMatch(page, /confirmByToken/);

    const token = "abcdefghijklmnopqrst";
    const state = confirmGetState({ token });
    assert.equal(state.view, "prompt");
    if (state.view === "prompt") {
      assert.equal(state.button, CONFIRM_BUTTON_LABEL);
      assert.equal(state.button, "Confirm subscription");
      assert.equal(state.token, token);
    }
    assert.equal(confirmGetState({}).view, "failed");
    assert.notEqual(confirmGetState({ token }).view, "done");
    assert.equal(confirmGetState({ done: "1", token }).view, "done");

    const route = read("src/app/api/confirm/route.ts");
    assert.match(route, /export async function POST/);
    assert.match(route, /export async function GET/);
    assert.match(route, /confirmPost\(/);
    assert.doesNotMatch(route, /confirmByToken/);
    const getFn = route.slice(route.indexOf("export async function GET"));
    assert.doesNotMatch(getFn, /confirmPost/);
    assert.match(getFn, /303/);
  });

  it("POST /confirm activates, and a bad token does not touch the database", async () => {
    let seen = "";
    const ok = await confirmPost("abcdefghijklmnopqrst", async (token) => {
      seen = token;
      return "ada@burgerprice.com";
    });
    assert.equal(seen, "abcdefghijklmnopqrst");
    assert.deepEqual(ok, { activated: true, email: "ada@burgerprice.com" });

    const missed = await confirmPost("abcdefghijklmnopqrst", async () => null);
    assert.deepEqual(missed, { activated: false, email: null });

    await withEnv({ DATABASE_URL: undefined }, async () => {
      const bad = await confirmPost("nope");
      assert.deepEqual(bad, { activated: false, email: null });
    });
  });

  it("wires test_to through the workflow and fails closed without CRON_SECRET", () => {
    const send = read(".github/workflows/newsletter-send.yml");
    assert.match(send, /test_to:/);
    assert.match(send, /test_to=\$\{ENC\}/);
    assert.match(send, /exit 1/);
    assert.doesNotMatch(send, /skipping/);
    const secretGuard = send.slice(send.indexOf("CRON_SECRET unavailable"));
    assert.match(secretGuard, /exit 1/);
    assert.doesNotMatch(secretGuard.slice(0, secretGuard.indexOf("exit 1")), /exit 0/);

    const deploy = read(".github/workflows/deploy-cloud-run.yml");
    assert.match(deploy, /FROM: \$\{\{ vars\.NEWSLETTER_FROM \}\}/);
    assert.match(deploy, /REPLY_TO: \$\{\{ vars\.NEWSLETTER_REPLY_TO \}\}/);
    assert.match(deploy, /NEWSLETTER_FROM=\$\{\{ steps\.nl\.outputs\.from \}\}/);
    assert.match(deploy, /NEWSLETTER_REPLY_TO=\$\{\{ steps\.nl\.outputs\.reply_to \}\}/);
  });
});

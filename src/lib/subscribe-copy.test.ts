import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { newsletterConfig } from "./email/provider.ts";
import {
  SUBSCRIBE_SUCCESS_WHEN_HELD,
  SUBSCRIBE_SUCCESS_WHEN_SENDING,
  citySubscribeSource,
  cleanSubscribeSource,
  issueSubscribeSource,
  subscribeSuccessMessage,
} from "./subscribe-copy.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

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

describe("subscribe success copy", () => {
  it("keeps the inbox copy when sending is on", () => {
    assert.equal(
      subscribeSuccessMessage(true),
      SUBSCRIBE_SUCCESS_WHEN_SENDING,
    );
    assert.match(SUBSCRIBE_SUCCESS_WHEN_SENDING, /Watch your inbox/);
  });

  it("uses the held copy when sending is off", () => {
    assert.equal(subscribeSuccessMessage(false), SUBSCRIBE_SUCCESS_WHEN_HELD);
    assert.equal(
      SUBSCRIBE_SUCCESS_WHEN_HELD,
      "You're on the list. We'll email you a confirm link before your first Monday print.",
    );
    assert.doesNotMatch(SUBSCRIBE_SUCCESS_WHEN_HELD, /Watch your inbox/);
  });

  it("follows NEWSLETTER_SEND_ENABLED", async () => {
    await withEnv({ NEWSLETTER_SEND_ENABLED: "false" }, () => {
      assert.equal(
        subscribeSuccessMessage(newsletterConfig().enabled),
        SUBSCRIBE_SUCCESS_WHEN_HELD,
      );
    });
    await withEnv({ NEWSLETTER_SEND_ENABLED: undefined }, () => {
      assert.equal(
        subscribeSuccessMessage(newsletterConfig().enabled),
        SUBSCRIBE_SUCCESS_WHEN_HELD,
      );
    });
    await withEnv({ NEWSLETTER_SEND_ENABLED: "true" }, () => {
      assert.equal(
        subscribeSuccessMessage(newsletterConfig().enabled),
        SUBSCRIBE_SUCCESS_WHEN_SENDING,
      );
    });
  });
});

describe("subscribe source param", () => {
  it("keeps each placement source", () => {
    assert.equal(cleanSubscribeSource("home"), "home");
    assert.equal(cleanSubscribeSource("newsletter"), "newsletter");
    assert.equal(
      cleanSubscribeSource(citySubscribeSource("new-york-ny")),
      "city:new-york-ny",
    );
    assert.equal(
      cleanSubscribeSource(issueSubscribeSource("2026-11-30")),
      "issue:2026-11-30",
    );
    assert.equal(
      cleanSubscribeSource(issueSubscribeSource("2026-11-30T00:00:00.000Z")),
      "issue:2026-11-30",
    );
  });

  it("normalizes junk and falls back when the source is empty", () => {
    assert.equal(cleanSubscribeSource("  City:New-York-NY  "), "city:new-york-ny");
    assert.equal(cleanSubscribeSource("city:new york!!"), "city:newyork");
    assert.equal(cleanSubscribeSource(""), "web");
    assert.equal(cleanSubscribeSource("   "), "web");
    assert.equal(cleanSubscribeSource(null), "web");
    assert.equal(cleanSubscribeSource(12), "web");
    assert.equal(cleanSubscribeSource("a".repeat(80)).length, 64);
  });

  it("is what the subscribe route stores", () => {
    const route = read("src/app/api/subscribe/route.ts");
    const subscribers = read("src/lib/subscribers.ts");
    const migration = read("db/migrations/001_newsletter_subscribers.sql");
    assert.match(route, /cleanSubscribeSource\(body\.source\)/);
    assert.match(
      route,
      /upsertSubscriber\(email, cleanSubscribeSource\(body\.source\)\)/,
    );
    assert.match(route, /subscribeSuccessMessage\(sending\)/);
    assert.match(migration, /\bsource\s+TEXT/);
    assert.match(
      subscribers,
      /INSERT INTO newsletter_subscribers \(email, source,/,
    );
  });
});

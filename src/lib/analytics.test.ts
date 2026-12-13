import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeMeasurementId,
  trackEvent,
  trackFromLinkData,
  trackedLinkProps,
} from "./analytics.ts";

test("normalizeMeasurementId accepts GA4 ids and rejects junk", () => {
  assert.equal(normalizeMeasurementId(" g-abc123xyz "), "G-ABC123XYZ");
  assert.equal(normalizeMeasurementId(undefined), null);
  assert.equal(normalizeMeasurementId(""), null);
  assert.equal(normalizeMeasurementId("UA-12345-1"), null);
  assert.equal(normalizeMeasurementId("G-'};alert(1)//"), null);
});

test("trackEvent is a no-op without gtag", () => {
  assert.equal(trackEvent("outbound_click", { city: "Austin" }), false);
});

test("link data attributes round-trip into the right event", () => {
  const calls: unknown[][] = [];
  (globalThis as unknown as { window: unknown }).window = {
    gtag: (...args: unknown[]) => calls.push(args),
  };
  try {
    const props = trackedLinkProps("outbound_click", "Austin", "Dan's Hamburgers");
    const ok = trackFromLinkData(
      {
        gaEvent: props["data-ga-event"],
        gaCity: props["data-ga-city"],
        gaRestaurant: props["data-ga-restaurant"],
      },
      "https://example.com",
    );
    assert.equal(ok, true);
    assert.deepEqual(calls[0], [
      "event",
      "outbound_click",
      { city: "Austin", restaurant: "Dan's Hamburgers", link_url: "https://example.com" },
    ]);
    assert.equal(trackFromLinkData({ gaEvent: "directions_click", gaCity: "Miami", gaRestaurant: "X" }), true);
    assert.deepEqual(calls[1], ["event", "directions_click", { city: "Miami", restaurant: "X" }]);
    assert.equal(trackFromLinkData({ gaEvent: "other" }), false);
  } finally {
    delete (globalThis as unknown as { window?: unknown }).window;
  }
});

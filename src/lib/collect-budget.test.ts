import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COLLECT_BUDGET_ERROR,
  COLLECT_FETCH_TIMEOUT_MS,
  COLLECT_TIME_BUDGET_MS,
  VERCEL_COLLECT_TIME_BUDGET_MS,
  collectTimeBudgetMs,
  nextCollectAction,
  orderCollectCities,
  shouldRunRetryPass,
} from "./collect-budget.ts";

describe("collect time budget and order", () => {
  it("prints cities missing this week's snapshot before cities already on the tape", () => {
    const cities = [
      { slug: "austin-tx", has: true },
      { slug: "dallas-tx", has: false },
      { slug: "boston-ma", has: true },
      { slug: "miami-fl", has: false },
    ];
    const ordered = orderCollectCities(cities, (city) => city.has);
    assert.deepEqual(
      ordered.map((city) => city.slug),
      ["dallas-tx", "miami-fl", "austin-tx", "boston-ma"],
    );
  });

  it("stops starting new cities at 780s and still records cities that already printed", () => {
    assert.equal(COLLECT_TIME_BUDGET_MS, 780_000);
    assert.equal(COLLECT_FETCH_TIMEOUT_MS, 90_000);
    assert.match(COLLECT_BUDGET_ERROR, /time budget/);

    const cities = [
      { slug: "dallas-tx", has: false },
      { slug: "miami-fl", has: false },
      { slug: "austin-tx", has: true },
    ];
    const ordered = orderCollectCities(cities, (city) => city.has);
    const elapsed = [1000, 780_000, 800_000];
    let stopped = false;
    const actions = ordered.map((city, index) => {
      const action = nextCollectAction(city.has, elapsed[index], stopped);
      if (action === "failed") stopped = true;
      return [city.slug, action] as const;
    });

    assert.deepEqual(actions, [
      ["dallas-tx", "start"],
      ["miami-fl", "failed"],
      ["austin-tx", "existing"],
    ]);
    assert.equal(nextCollectAction(false, 779_999, false), "start");
    assert.equal(nextCollectAction(false, 780_000, false), "failed");
  });

  it("caps the Vercel budget at 230s so a 300s Hobby kill cannot land mid-city", () => {
    assert.equal(VERCEL_COLLECT_TIME_BUDGET_MS, 230_000);
    assert.ok(VERCEL_COLLECT_TIME_BUDGET_MS < 300_000);
    assert.equal(collectTimeBudgetMs({}), COLLECT_TIME_BUDGET_MS);
    assert.equal(collectTimeBudgetMs({ VERCEL: "1" }), VERCEL_COLLECT_TIME_BUDGET_MS);
    assert.equal(
      nextCollectAction(false, 230_000, false, VERCEL_COLLECT_TIME_BUDGET_MS),
      "failed",
    );
    assert.equal(
      nextCollectAction(false, 229_999, false, VERCEL_COLLECT_TIME_BUDGET_MS),
      "start",
    );
    assert.equal(shouldRunRetryPass(200_000, 1, VERCEL_COLLECT_TIME_BUDGET_MS), false);
    assert.equal(shouldRunRetryPass(100_000, 1, VERCEL_COLLECT_TIME_BUDGET_MS), true);
  });
});

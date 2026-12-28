import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LLM_MAX_ATTEMPTS, isRateLimitError, isTimeoutError, isTransientLlmError, llmRetryDelayMs, parseGeminiFallbacks } from "./llm.ts";
import { COLLECT_TIME_BUDGET_MS, shouldRunRetryPass } from "./collect-budget.ts";

describe("Gemini 429 backoff", () => {
  it("recognizes Vertex 429 / RESOURCE_EXHAUSTED", () => {
    assert.equal(isRateLimitError(new Error('Gemini API error 429: { "status": "RESOURCE_EXHAUSTED" }')), true);
    assert.equal(isRateLimitError("Gemini API error 429: {\n  \"error\": {}"), true);
    assert.equal(isRateLimitError(new Error("Gemini API error 500: boom")), false);
    assert.equal(isRateLimitError(undefined), false);
  });
  it("rate-limit delays grow exponentially, capped, with up to 50% jitter", () => {
    assert.deepEqual([0, 1, 2, 3].map((a) => llmRetryDelayMs(a, true, () => 0)), [8000, 16000, 30000, 30000]);
    assert.equal(llmRetryDelayMs(0, true, () => 1), 12000);
    assert.equal(llmRetryDelayMs(2, true, () => 1), 45000);
  });
  it("non-rate-limit transient delays stay short", () => {
    assert.deepEqual([0, 1, 2].map((a) => llmRetryDelayMs(a, false, () => 0)), [2000, 4000, 8000]);
  });
  it("worst-case 429 waits for one call stay under ~90s", () => {
    let total = 0;
    for (let a = 0; a < LLM_MAX_ATTEMPTS - 1; a++) total += llmRetryDelayMs(a, true, () => 1);
    assert.ok(total <= 90_000, `total ${total}`);
  });
  it("retry pass only when cooldown + a city fits the budget", () => {
    assert.equal(shouldRunRetryPass(200_000, 2), true);
    assert.equal(shouldRunRetryPass(COLLECT_TIME_BUDGET_MS - 60_000, 1), false);
    assert.equal(shouldRunRetryPass(100_000, 0), false);
  });
  it("parses fallback targets from the deploy env (; separated)", () => {
    assert.deepEqual(parseGeminiFallbacks("gemini-3.7-flash@us-central1;gemini-2.5-flash@global"), [
      { model: "gemini-3.7-flash", location: "us-central1" },
      { model: "gemini-2.5-flash", location: "global" },
    ]);
    assert.deepEqual(parseGeminiFallbacks("gemini-2.5-flash"), [{ model: "gemini-2.5-flash", location: "global" }]);
    assert.deepEqual(parseGeminiFallbacks(""), []);
    assert.deepEqual(parseGeminiFallbacks(undefined), []);
    assert.deepEqual(parseGeminiFallbacks("bad model@x/y"), []);
  });
  it("recognizes fetch timeout errors as transient", () => {
    assert.equal(isTimeoutError(new Error("Gemini generateContent timed out after 90000ms")), true);
    assert.equal(isTransientLlmError(new Error("Gemini generateContent timed out after 90000ms")), true);
    assert.equal(isTimeoutError(new Error("Gemini API error 400: bad request")), false);
  });
});

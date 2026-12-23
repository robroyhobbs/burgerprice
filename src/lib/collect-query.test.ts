import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isCollectQueryError, parseCollectQuery } from "./collect-query.ts";

function parse(qs: string) {
  return parseCollectQuery(new URLSearchParams(qs));
}

describe("parseCollectQuery", () => {
  it("defaults to a full weekly collect", () => {
    const q = parse("");
    assert.equal(isCollectQueryError(q), false);
    if (isCollectQueryError(q)) return;
    assert.deepEqual(q, {
      dry: false,
      slug: null,
      skipFinalize: false,
      finalizeOnly: false,
    });
  });

  it("accepts slug or city for a single-city write", () => {
    const bySlug = parse("slug=dallas-tx&skip_finalize=1");
    const byCity = parse("city=miami-fl");
    assert.equal(isCollectQueryError(bySlug), false);
    assert.equal(isCollectQueryError(byCity), false);
    if (isCollectQueryError(bySlug) || isCollectQueryError(byCity)) return;
    assert.equal(bySlug.slug, "dallas-tx");
    assert.equal(bySlug.skipFinalize, true);
    assert.equal(bySlug.dry, false);
    assert.equal(byCity.slug, "miami-fl");
    assert.equal(byCity.skipFinalize, false);
  });

  it("keeps dry=1 as a no-write preview and still requires a city", () => {
    const missing = parse("dry=1");
    assert.equal(isCollectQueryError(missing), true);
    if (isCollectQueryError(missing)) {
      assert.match(missing.error, /requires slug/);
    }
    const preview = parse("dry=1&city=austin-tx");
    assert.equal(isCollectQueryError(preview), false);
    if (isCollectQueryError(preview)) return;
    assert.equal(preview.dry, true);
    assert.equal(preview.slug, "austin-tx");
  });

  it("accepts finalize_only on its own", () => {
    const q = parse("finalize_only=1");
    assert.equal(isCollectQueryError(q), false);
    if (isCollectQueryError(q)) return;
    assert.equal(q.finalizeOnly, true);
    assert.equal(q.slug, null);
  });

  it("rejects finalize_only combined with collect or dry flags", () => {
    for (const qs of [
      "finalize_only=1&slug=dallas-tx",
      "finalize_only=true&city=dallas-tx",
      "finalize_only=1&dry=1&slug=dallas-tx",
      "finalize_only=1&skip_finalize=1",
    ]) {
      const q = parse(qs);
      assert.equal(isCollectQueryError(q), true, qs);
    }
  });
});

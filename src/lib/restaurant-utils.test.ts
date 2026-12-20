import { test } from "node:test";
import assert from "node:assert/strict";
import { getDirectionsUrl, restaurantAnchorIds } from "./restaurant-utils.ts";

test("getDirectionsUrl builds a Maps directions link from name, city, state", () => {
  const url = getDirectionsUrl("Joe's Burgers & Fries", "New York", "NY");
  assert.equal(
    url,
    "https://www.google.com/maps/dir/?api=1&destination=Joe%27s+Burgers+%26+Fries%2C+New+York%2C+NY",
  );
  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get("destination"), "Joe's Burgers & Fries, New York, NY");
});

test("getDirectionsUrl adds destination_place_id when present", () => {
  const parsed = new URL(getDirectionsUrl("Shake Shack", "Miami", "FL", " ChIJabc "));
  assert.equal(parsed.searchParams.get("api"), "1");
  assert.equal(parsed.searchParams.get("destination_place_id"), "ChIJabc");
  assert.equal(getDirectionsUrl("X", "Miami", "FL", "").includes("place_id"), false);
});

test("restaurantAnchorIds makes unique, URL-safe row anchors", () => {
  assert.deepEqual(
    restaurantAnchorIds(["Joe's Burgers & Fries", "Shake Shack", "Shake Shack", "Café Délice", "!!!"]),
    ["r-joe-s-burgers-and-fries", "r-shake-shack", "r-shake-shack-2", "r-cafe-delice", "r-5"],
  );
});

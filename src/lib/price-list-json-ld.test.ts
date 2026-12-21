import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCityPriceListJsonLd, jsonLdScript } from "./price-list-json-ld.ts";
import type { RawPrice } from "./types.ts";

const city = { name: "Dallas", state: "TX", slug: "dallas-tx" };
const row = (r: Partial<RawPrice>): RawPrice => ({
  restaurant: "X",
  burger: "Burger",
  price: 5,
  source: "menu",
  category: "casual",
  ...r,
});

test("ItemList follows table order and links each row anchor", () => {
  const ld = buildCityPriceListJsonLd(
    city,
    [
      row({ restaurant: "Goodfriend", price: 16, category: "premium" }),
      row({ restaurant: "Shake Shack", price: 9.49, burger: "ShackBurger", website: "https://shakeshack.com" }),
      row({ restaurant: "McDonald's", price: 6.29, category: "fast_food", burger: "Big Mac" }),
      row({ restaurant: "Shake Shack", price: 8.99 }),
    ],
    "https://burgerprice.com",
    "2026-12-21",
  )!;
  assert.equal(ld["@type"], "ItemList");
  assert.equal(ld.numberOfItems, 4);
  type Item = {
    position: number;
    name: string;
    url: string;
    item: Record<string, unknown> & { address: Record<string, unknown> };
  };
  const items = ld.itemListElement as Item[];
  assert.deepEqual(
    items.map((i) => [i.position, i.name, i.url]),
    [
      [1, "McDonald's", "https://burgerprice.com/cities/dallas-tx#r-mcdonald-s"],
      [2, "Shake Shack", "https://burgerprice.com/cities/dallas-tx#r-shake-shack"],
      [3, "Shake Shack", "https://burgerprice.com/cities/dallas-tx#r-shake-shack-2"],
      [4, "Goodfriend", "https://burgerprice.com/cities/dallas-tx#r-goodfriend"],
    ],
  );
  const first = items[0].item;
  assert.equal(first["@type"], "Restaurant");
  assert.equal(first.servesCuisine, "Burgers");
  assert.equal(first.address.addressLocality, "Dallas");
  assert.deepEqual(first.makesOffer, {
    "@type": "Offer",
    price: "6.29",
    priceCurrency: "USD",
    itemOffered: { "@type": "MenuItem", name: "Big Mac" },
  });
  assert.equal(first.url, undefined);
  assert.equal(items[2].item.url, "https://shakeshack.com");
  assert.equal("priceRange" in first, false);
});

test("no rows means no ItemList", () => {
  assert.equal(buildCityPriceListJsonLd(city, [], "https://burgerprice.com"), null);
  assert.equal(buildCityPriceListJsonLd(city, null, "https://burgerprice.com"), null);
  assert.equal(
    buildCityPriceListJsonLd(city, [row({ price: NaN }), row({ restaurant: " " })], "https://burgerprice.com"),
    null,
  );
});

test("jsonLdScript escapes < so a value cannot close the script tag", () => {
  const out = jsonLdScript({ name: "</script><b>" });
  assert.equal(out.includes("<"), false);
  assert.deepEqual(JSON.parse(out), { name: "</script><b>" });
});

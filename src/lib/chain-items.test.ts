import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";

register(new URL("./ts-resolve-hook.mjs", import.meta.url));

const {
  CHAINS,
  chainBySlug,
  chainForRow,
  chainPriceInWeek,
  chainRowInWeek,
  matchesChain,
  normalizeName,
  sourceLabel,
  splitQualifiers,
} = await import("./chain-items.ts");

const bigMac = chainBySlug("big-mac")!;
const shack = chainBySlug("shackburger")!;

const row = (restaurant: string, burger: string, price: number) => ({
  restaurant,
  burger,
  price,
});

describe("normalizeName", () => {
  it("folds case, accents, apostrophes and punctuation", () => {
    assert.equal(normalizeName("McDonald\u2019s"), "mcdonalds");
    assert.equal(normalizeName("McDonald's"), "mcdonalds");
    assert.equal(normalizeName("  CAFÉ   Bistro "), "cafe bistro");
    assert.equal(normalizeName("Snoball & Burger Shack"), "snoball and burger shack");
  });

  it("splits parenthetical qualifiers off the base name", () => {
    assert.deepEqual(splitQualifiers("ShackBurger (Single)"), {
      base: "shackburger",
      qualifiers: ["single"],
    });
    assert.deepEqual(splitQualifiers("Big Mac"), { base: "big mac", qualifiers: [] });
  });
});

describe("registry", () => {
  it("has a unique slug per chain and finds each by slug", () => {
    const slugs = CHAINS.map((c) => c.slug);
    assert.equal(new Set(slugs).size, slugs.length);
    assert.equal(chainBySlug("big-mac")?.item, "Big Mac");
    assert.equal(chainBySlug("nope"), null);
  });
});

describe("Big Mac matching", () => {
  it("matches the spellings the collector writes", () => {
    for (const name of ["McDonald's", "McDonalds", "McDonald\u2019s", "MCDONALD'S"]) {
      assert.equal(matchesChain(row(name, "Big Mac", 5.99), bigMac), true, name);
    }
  });

  it("rejects other McDonald's items and Big Mac look-alikes", () => {
    assert.equal(matchesChain(row("McDonald's", "Quarter Pounder with Cheese", 6.5), bigMac), false);
    assert.equal(matchesChain(row("McDonald's", "Double Big Mac", 7.5), bigMac), false);
    assert.equal(matchesChain(row("McDonald's", "Big Mac Meal", 9.5), bigMac), false);
    assert.equal(matchesChain(row("Burger King", "Big Mac", 5.5), bigMac), false);
  });

  it("rejects a price outside the sanity bounds", () => {
    assert.equal(matchesChain(row("McDonald's", "Big Mac", 0), bigMac), false);
    assert.equal(matchesChain(row("McDonald's", "Big Mac", 59), bigMac), false);
    assert.equal(matchesChain(row("McDonald's", "Big Mac", Number.NaN), bigMac), false);
  });
});

describe("ShackBurger matching", () => {
  it("matches single ShackBurgers and Shake Shack location names", () => {
    assert.equal(matchesChain(row("Shake Shack", "ShackBurger", 7.49), shack), true);
    assert.equal(matchesChain(row("Shake Shack", "ShackBurger (Single)", 7.99), shack), true);
    assert.equal(matchesChain(row("Shake Shack", "ShackBurger (single)", 7.99), shack), true);
    assert.equal(
      matchesChain(row("Shake Shack (Madison Square Park)", "ShackBurger", 7.99), shack),
      true,
    );
  });

  it("rejects doubles, premium offerings and other Shack names", () => {
    assert.equal(matchesChain(row("Shake Shack (The DUMBO)", "ShackBurger (Double)", 12.49), shack), false);
    assert.equal(
      matchesChain(row("Shake Shack (Premium Offering)", "ShackBurger (Premium Offering)", 12.59), shack),
      false,
    );
    assert.equal(matchesChain(row("Killer PoShack", "The Killer Burger", 14), shack), false);
    assert.equal(matchesChain(row("Snoball & Burger Shack (Bub's NOLA)", "Bub Burger", 11), shack), false);
  });
});

describe("exact chain matches", () => {
  it("excludes variants and untracked items", () => {
    const rows = [
      row("Five Guys", "Cheeseburger (Single)", 12.19),
      row("Five Guys", "Bacon Cheeseburger", 12.39),
      row("Five Guys", "Little Cheeseburger", 9.19),
      row("Wendy's", "Dave's Single Combo", 9.99),
      row("Wendy's", "Baconator", 10.49),
      row("Burger King", "Whopper", 6.99),
    ];
    for (const r of rows) assert.equal(chainForRow(r), null, r.burger);
  });

  it("maps a row to its chain for city-page links", () => {
    assert.equal(chainForRow(row("Five Guys", "Cheeseburger", 11.79))?.slug,"five-guys-cheeseburger");
    assert.equal(chainForRow(row("Wendy’s", "Dave’s Single", 5.99))?.slug,"wendys-daves-single");
    assert.equal(chainForRow(row("McDonald's", "Big Mac", 6.39))?.slug, "big-mac");
    assert.equal(chainForRow(row("Shake Shack", "ShackBurger (Single)", 8.19))?.slug, "shackburger");
  });
});

describe("chainRowInWeek", () => {
  it("returns null when the item is not on the tape", () => {
    assert.equal(chainRowInWeek([row("Wendy's", "Baconator", 10)], bigMac), null);
    assert.equal(chainRowInWeek(null, bigMac), null);
    assert.equal(chainRowInWeek(undefined, bigMac), null);
    assert.equal(chainPriceInWeek([], bigMac), null);
  });

  it("keeps the lower price and its source when the item appears twice", () => {
    const found = chainRowInWeek(
      [
        { ...row("Shake Shack (The DUMBO)", "ShackBurger", 8.99), source: "menu" },
        { ...row("Shake Shack", "ShackBurger (Single)", 7.99), source: "website" },
      ],
      shack,
    );
    assert.deepEqual(found, { price: 7.99, source: "website" });
  });
});

describe("sourceLabel", () => {
  it("normalizes known sources and drops unknown ones", () => {
    assert.equal(sourceLabel("DoorDash"), "DoorDash");
    assert.equal(sourceLabel("doordash"), "DoorDash");
    assert.equal(sourceLabel("Uber Eats"), "Uber Eats");
    assert.equal(sourceLabel("website"), "Website");
    assert.equal(sourceLabel("menu"), "Menu");
    assert.equal(sourceLabel("llm guess"), null);
    assert.equal(sourceLabel(null), null);
  });
});

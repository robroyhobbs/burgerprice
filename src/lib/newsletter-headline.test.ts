import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderIssueEmail } from "./email/templates.ts";
import {
  buildEditionMetaDescription,
  EDITION_META_MAX,
  genericEditionDescription,
  shortCityName,
  stripNewsletterBrandPrefix,
} from "./newsletter-headline.ts";
import { buildNewsletterCaption, newsletterShareUrl } from "./share.ts";
import type { NewsletterEdition } from "./types.ts";

const LIVE =
  "BPI Weekly: Broad Coastal Pullback Sinks Index as Chicago Mounts Bullish Divergence";
const LIVE_BODY =
  "Broad Coastal Pullback Sinks Index as Chicago Mounts Bullish Divergence";

function brandCount(s: string): number {
  return s.match(/bpi weekly/gi)?.length ?? 0;
}

function edition(headline: string, sectionsHeadline = headline): NewsletterEdition {
  return {
    id: "1",
    week_of: "2026-12-05",
    headline,
    created_at: "2026-12-05T15:00:00Z",
    sections: {
      headline: sectionsHeadline,
      marketOverview: "Coastal baskets gave ground.",
      theTape: [],
      citySpotlight: { city: "Chicago", narrative: "The board diverged." },
      burgerOfTheWeek: {
        restaurant: "Au Cheval",
        burger: "Single",
        city: "Chicago",
        price: 19,
        review: "Still the print.",
      },
      theSpread: {
        cheapest: { restaurant: "A", city: "Austin", price: 5 },
        mostExpensive: { restaurant: "B", city: "New York", price: 22 },
        commentary: "Wide.",
      },
      analystsCorner: { title: "Notes", essay: "Hold the line." },
    },
  };
}

describe("stripNewsletterBrandPrefix", () => {
  it("strips a leading BPI Weekly prefix and the listed separators", () => {
    assert.equal(stripNewsletterBrandPrefix(LIVE), LIVE_BODY);
    assert.equal(stripNewsletterBrandPrefix("bpi weekly: lowercase desk"), "lowercase desk");
    assert.equal(stripNewsletterBrandPrefix("BPI WEEKLY — em dash"), "em dash");
    assert.equal(stripNewsletterBrandPrefix("BPI Weekly – en dash"), "en dash");
    assert.equal(stripNewsletterBrandPrefix("BPI Weekly - hyphen"), "hyphen");
    assert.equal(stripNewsletterBrandPrefix("BPI Weekly · middle dot"), "middle dot");
    assert.equal(
      stripNewsletterBrandPrefix("BPI Weekly Newsletter: the print"),
      "the print",
    );
    assert.equal(
      stripNewsletterBrandPrefix("  bpi   weekly   newsletter:   padded  "),
      "padded",
    );
  });

  it("leaves a headline alone when it has no leading brand prefix", () => {
    assert.equal(stripNewsletterBrandPrefix("Beef is a mood"), "Beef is a mood");
    assert.equal(
      stripNewsletterBrandPrefix("BPI Weekly Market Report"),
      "BPI Weekly Market Report",
    );
    assert.equal(
      stripNewsletterBrandPrefix("The tape: BPI Weekly holds"),
      "The tape: BPI Weekly holds",
    );
    assert.equal(stripNewsletterBrandPrefix("  Beef is a mood  "), "  Beef is a mood  ");
  });

  it("keeps the original headline when stripping would empty it", () => {
    assert.equal(stripNewsletterBrandPrefix("BPI Weekly:"), "BPI Weekly:");
    assert.equal(stripNewsletterBrandPrefix("  BPI Weekly —  "), "  BPI Weekly —  ");
    assert.equal(
      stripNewsletterBrandPrefix("BPI Weekly Newsletter:"),
      "BPI Weekly Newsletter:",
    );
    assert.equal(stripNewsletterBrandPrefix(""), "");
  });
});

describe("newsletter brand appears once next to a prefixed headline", () => {
  it("builds an email subject with a single BPI Weekly", () => {
    const email = renderIssueEmail({
      edition: edition(LIVE),
      baseUrl: "https://burgerprice.com",
      unsubscribeUrl: "https://burgerprice.com/unsubscribe?token=abc",
      postalAddress: "PO Box 1, Austin, TX 78701",
    });
    assert.equal(email.subject, `BPI Weekly · ${LIVE_BODY}`);
    assert.equal(brandCount(email.subject), 1);
    assert.match(email.html, new RegExp(`<h1[^>]*>${LIVE}<`));
    assert.match(email.text, new RegExp(`^BPI WEEKLY · WEEK OF DECEMBER 5, 2026\\n${LIVE}$`, "m"));
  });

  it("still prefixes a headline that does not already carry the brand", () => {
    const email = renderIssueEmail({
      edition: edition("Beef is a mood"),
      baseUrl: "https://burgerprice.com",
      unsubscribeUrl: "https://burgerprice.com/unsubscribe?token=abc",
      postalAddress: "",
    });
    assert.equal(email.subject, "BPI Weekly · Beef is a mood");
    assert.equal(brandCount(email.subject), 1);
  });

  it("strips the brand from the sections headline when the edition headline is blank", () => {
    const email = renderIssueEmail({
      edition: edition("", LIVE),
      baseUrl: "https://burgerprice.com",
      unsubscribeUrl: "https://burgerprice.com/unsubscribe?token=abc",
      postalAddress: "",
    });
    assert.equal(email.subject, `BPI Weekly · ${LIVE_BODY}`);
    assert.match(email.html, new RegExp(`<h1[^>]*>${LIVE}<`));
  });

  it("keeps a brand-only headline in the subject rather than dropping it", () => {
    const email = renderIssueEmail({
      edition: edition("BPI Weekly:"),
      baseUrl: "https://burgerprice.com",
      unsubscribeUrl: "https://burgerprice.com/unsubscribe?token=abc",
      postalAddress: "",
    });
    assert.equal(email.subject, "BPI Weekly · BPI Weekly:");
  });

  it("quotes the headline once inside the share caption", () => {
    const caption = buildNewsletterCaption({
      weekOf: "2026-12-05",
      headline: LIVE,
    });
    assert.equal(
      caption,
      `BPI Weekly — week of Dec 5, 2026: "${LIVE_BODY}" The tape doesn't care about your feelings. Read the print: ${newsletterShareUrl("2026-12-05")}`,
    );
    assert.equal(brandCount(caption), 1);

    const plain = buildNewsletterCaption({
      weekOf: "2026-12-05",
      headline: "Beef is a mood",
    });
    assert.equal(
      plain,
      `BPI Weekly — week of Dec 5, 2026: "Beef is a mood" The tape doesn't care about your feelings. Read the print: ${newsletterShareUrl("2026-12-05")}`,
    );
  });
});

it("edition meta names climber, slide, and spread", () => {
  const line = buildEditionMetaDescription({
    weekOf: "2026-11-30",
    climber: { name: "Portland", rank: 7, spots: 3 },
    slider: { name: "Boston", rank: 5, spots: 1 },
    spread: {
      cheapest: { restaurant: "Wendy's", city: "Austin", price: 5.49 },
      mostExpensive: { restaurant: "Au Cheval", city: "Chicago", price: 22 },
    },
  });
  assert.equal(
    line,
    "BPI Weekly, week of Nov 30, 2026: Portland climbs 3 spots to #7, Boston slides 1 spot to #5. Burger spread $5.49 in Austin to $22 in Chicago.",
  );
  assert.ok(line.length <= EDITION_META_MAX);
});

it("edition meta drops spread when too long, falls back when empty", () => {
  const long = "X".repeat(60);
  const line = buildEditionMetaDescription({
    weekOf: "2026-11-30",
    climber: { name: long, rank: 1, spots: 2 },
    spread: {
      cheapest: { city: long, price: 5 },
      mostExpensive: { city: long, price: 9 },
    },
  });
  assert.ok(!line.includes("spread"));
  assert.ok(line.length <= EDITION_META_MAX);
  assert.equal(
    buildEditionMetaDescription({ weekOf: "2026-11-30", spread: null }),
    genericEditionDescription("2026-11-30"),
  );
});

it("edition meta drops state codes from spread cities", () => {
  const line = buildEditionMetaDescription({
    weekOf: "2026-01-05",
    climber: { name: "Los Angeles", rank: 3, spots: 6 },
    slider: { name: "Seattle", rank: 8, spots: 4 },
    spread: {
      cheapest: { city: "Los Angeles, CA", price: 4.65 },
      mostExpensive: { city: "New York, NY", price: 38 },
    },
  });
  assert.equal(
    line,
    "BPI Weekly, week of Jan 5, 2026: Los Angeles climbs 6 spots to #3, Seattle slides 4 spots to #8. Burger spread $4.65 in Los Angeles to $38 in New York.",
  );
  assert.equal(shortCityName("Washington, D.C."), "Washington, D.C.");
  assert.equal(shortCityName("Austin"), "Austin");
});

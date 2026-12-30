import { closure } from "./quality";
import type { RawPrice } from "./types";
import { restaurantAnchorIds, sortPricesForTable } from "./restaurant-utils";

export interface PriceListCity {
  name: string;
  state: string;
  slug: string;
}

/**
 * Schema.org ItemList for a city page's restaurant price table, in table
 * order. Each ListItem points at the row anchor (#r-<restaurant>) and carries
 * a Restaurant with the burger and price we printed. Only fields the page
 * shows: no invented price ranges, ratings, or street addresses.
 */
export function buildCityPriceListJsonLd(
  city: PriceListCity,
  prices: readonly RawPrice[] | null | undefined,
  base: string,
  weekOf?: string | null,
): Record<string, unknown> | null {
  const rows = sortPricesForTable(
    (prices ?? []).filter(
      (p) =>
        p &&
        typeof p.restaurant === "string" &&
        p.restaurant.trim() !== "" &&
        !closure(city.slug,p.restaurant) &&
        p.source !== "model-estimate" &&
        Number.isFinite(p.price) &&
        p.price > 0,
    ),
  );
  if (rows.length === 0) return null;

  const pageUrl = `${base}/cities/${city.slug}`;
  const ids = restaurantAnchorIds(rows.map((p) => p.restaurant));

  const itemListElement = rows.map((p, i) => {
    const restaurant: Record<string, unknown> = {
      "@type": "Restaurant",
      name: p.restaurant,
      servesCuisine: "Burgers",
      address: {
        "@type": "PostalAddress",
        addressLocality: city.name,
        addressRegion: city.state,
        addressCountry: "US",
      },
    };
    const site = p.website?.trim();
    if (site && /^https?:\/\//.test(site)) restaurant.url = site;
    const offer: Record<string, unknown> = {
      "@type": "Offer",
      price: p.price.toFixed(2),
      priceCurrency: "USD",
    };
    if (p.burger?.trim()) {
      offer.itemOffered = { "@type": "MenuItem", name: p.burger.trim() };
    }
    restaurant.makesOffer = offer;
    return {
      "@type": "ListItem",
      position: i + 1,
      name: p.restaurant,
      url: `${pageUrl}#${ids[i]}`,
      item: restaurant,
    };
  });

  const list: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Burger prices in ${city.name}, ${city.state}`,
    url: pageUrl,
    numberOfItems: itemListElement.length,
    itemListElement,
  };
  if (weekOf) list.dateModified = weekOf;
  return list;
}

/** JSON for a <script type="application/ld+json"> body, with "<" escaped. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

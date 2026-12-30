/**
 * Chain item matching. One menu item at one chain, matched the same way on
 * every page that talks about it (chain pages, city-page links, llms.txt).
 *
 * The collector writes whatever name the menu or delivery app showed:
 * "ShackBurger (Single)", "Shake Shack (Madison Square Park)", "McDonald's".
 * normalizeName folds case, accents, apostrophes and punctuation so those
 * compare equal. A chain page only ever includes ONE item, so look-alikes
 * that are a different product (ShackBurger (Double), a "Premium Offering"
 * row, Big Mac combos) do not match.
 *
 * Add a chain below only when one item is priced in most cities.
 */

export type ChainSlug = "big-mac" | "shackburger" | "five-guys-cheeseburger" | "wendys-daves-single";

export interface ChainDef {
  /** URL slug: /prices/<slug>. */
  slug: ChainSlug;
  /** Restaurant brand as people say it. */
  chain: string;
  /** The one menu item this page tracks. */
  item: string;
  /** Short name used in titles and sentences. */
  label: string;
  /** Normalized restaurant names that count as this chain. */
  restaurantAliases: readonly string[];
  /** Normalized item names that count as this item. */
  itemAliases: readonly string[];
  /** Sanity bounds in dollars. A price outside them is a scrape error. */
  minPrice: number;
  maxPrice: number;
  /** One line of context for the page. Facts only. */
  blurb: string;
}

export const CHAINS: readonly ChainDef[] = [
  {
    slug: "big-mac",
    chain: "McDonald's",
    item: "Big Mac",
    label: "Big Mac",
    restaurantAliases: ["mcdonalds", "mcdonald s"],
    itemAliases: ["big mac"],
    minPrice: 2.5,
    maxPrice: 15,
    blurb:
      "The Big Mac is the most-quoted burger on earth. The Economist built an index on it. We just price it every week, in every city on the board.",
  },
  {
    slug: "shackburger",
    chain: "Shake Shack",
    item: "ShackBurger",
    label: "ShackBurger",
    restaurantAliases: ["shake shack", "shakeshack"],
    itemAliases: ["shackburger", "shack burger"],
    minPrice: 4,
    maxPrice: 20,
    blurb:
      "The ShackBurger is the fast-casual benchmark: single patty, same build, priced city by city.",
  },
  {
    slug: "five-guys-cheeseburger",
    chain: "Five Guys", item: "Cheeseburger", label: "Five Guys Cheeseburger",
    restaurantAliases: ["five guys", "five guys burgers and fries"],
    itemAliases: ["cheeseburger"], minPrice: 4, maxPrice: 30,
    blurb: "Only the regular Cheeseburger counts here. The Little Cheeseburger and Bacon Cheeseburger sit out this comparison.",
  },
  {
    slug: "wendys-daves-single",
    chain: "Wendy's", item: "Dave's Single", label: "Wendy’s Dave’s Single",
    restaurantAliases: ["wendys", "wendy s"], itemAliases: ["daves single", "dave s single"],
    minPrice: 2.5, maxPrice: 20,
    blurb: "We compare Dave’s Single on its own. Doubles, Baconators and combo meals are excluded.",
  },
];

/** Qualifiers in parentheses that still mean the same single item. */
const SAME_ITEM_QUALIFIERS: ReadonlySet<string> = new Set([
  "single",
  "regular",
  "classic",
]);

export function chainBySlug(slug: string): ChainDef | null {
  return CHAINS.find((c) => c.slug === slug) ?? null;
}

/** Lowercase, no accents, no apostrophes, punctuation and runs of space folded. */
export function normalizeName(raw: string): string {
  return String(raw ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc'`]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** "ShackBurger (Single)" -> base "shackburger", qualifiers ["single"]. */
export function splitQualifiers(raw: string): {
  base: string;
  qualifiers: string[];
} {
  const text = String(raw ?? "");
  const qualifiers: string[] = [];
  const bare = text.replace(/\(([^)]*)\)/g, (_m, inner: string) => {
    const q = normalizeName(inner);
    if (q) qualifiers.push(q);
    return " ";
  });
  return { base: normalizeName(bare), qualifiers };
}

export interface MatchablePrice {
  restaurant: string;
  burger: string;
  price: number;
}

/**
 * True when the row is this chain's tracked item with a believable price.
 * Restaurant parentheticals are locations ("Shake Shack (The DUMBO)") and are
 * ignored; item parentheticals must be on the same-item list.
 */
export function matchesChain(row: MatchablePrice, chain: ChainDef): boolean {
  if (!Number.isFinite(row.price) || row.price < chain.minPrice) return false;
  if (row.price > chain.maxPrice) return false;

  const restaurant = splitQualifiers(row.restaurant);
  if (!chain.restaurantAliases.includes(restaurant.base)) return false;
  if (restaurant.qualifiers.some((q) => q.includes("premium"))) return false;

  const item = splitQualifiers(row.burger);
  if (!chain.itemAliases.includes(item.base)) return false;
  if (chain.slug === "five-guys-cheeseburger" && item.qualifiers.length) return false;
  return item.qualifiers.every((q) => SAME_ITEM_QUALIFIERS.has(q));
}

/** Which tracked chain item a row is, if any. Used for city-page links. */
export function chainForRow(row: MatchablePrice): ChainDef | null {
  return CHAINS.find((chain) => matchesChain(row, chain)) ?? null;
}

export interface ChainRow {
  price: number;
  /** Where the collector read it: menu, website, DoorDash, Uber Eats. */
  source: string | null;
}

/**
 * The chain item's row in one city-week, or null. When the tape holds the
 * item twice (two locations), the lower price stands: the standard menu price,
 * not a premium location.
 */
export function chainRowInWeek(
  rows: readonly (MatchablePrice & { source?: string | null })[] | null | undefined,
  chain: ChainDef,
): ChainRow | null {
  let best: ChainRow | null = null;
  for (const row of rows ?? []) {
    if (!matchesChain(row, chain)) continue;
    if (best == null || row.price < best.price) {
      best = { price: row.price, source: row.source ?? null };
    }
  }
  return best;
}

export function chainPriceInWeek(
  rows: readonly MatchablePrice[] | null | undefined,
  chain: ChainDef,
): number | null {
  return chainRowInWeek(rows, chain)?.price ?? null;
}

/** "doordash" / "DoorDash" / "ubereats" -> one display label. */
export function sourceLabel(source: string | null | undefined): string | null {
  const key = normalizeName(source ?? "").replace(/ /g, "");
  if (!key) return null;
  if (key === "modelestimate") return "Estimate";
  if (key === "officialmenu") return "Menu checked";
  if (key === "doordash") return "DoorDash";
  if (key === "ubereats") return "Uber Eats";
  if (key === "website") return "Website";
  if (key === "menu") return "Menu";
  return null;
}

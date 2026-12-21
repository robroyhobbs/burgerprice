/**
 * Get a URL for a restaurant — returns the website if valid, otherwise a Google Maps search link.
 */
export function getRestaurantUrl(
  name: string,
  city: string,
  state: string,
  website?: string | null,
): string {
  if (
    website &&
    (website.startsWith("https://") || website.startsWith("http://"))
  ) {
    return website;
  }

  return `https://www.google.com/maps/search/${encodeURIComponent(name + " " + city + " " + state)}`;
}

/**
 * Google Maps turn-by-turn link for a restaurant. Prefers a place id when the
 * data has one; otherwise routes to "<name>, <city>, <state>".
 */
export function getDirectionsUrl(
  name: string,
  city: string,
  state: string,
  placeId?: string | null,
): string {
  const destination = [name, city, state]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(", ");
  const params = new URLSearchParams({ api: "1", destination });
  const id = placeId?.trim();
  if (id) params.set("destination_place_id", id);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/**
 * Stable, unique in-page anchor ids ("r-<slug>") for a list of restaurant
 * names, so a visitor can link straight to one restaurant's row. Repeat
 * names get a numeric suffix ("r-shake-shack-2"); empty slugs fall back to
 * "r-<index+1>".
 */
export function restaurantAnchorIds(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name, i) => {
    const slug = name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const base = "r-" + (slug || String(i + 1));
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : base + "-" + n;
  });
}

/**
 * Order a city's price rows the way the city page table shows them:
 * fast food, then casual, then premium; cheapest first within a tier.
 * Shared by the table and its ItemList JSON-LD so positions match.
 */
export function sortPricesForTable<T extends { category: string; price: number }>(
  prices: readonly T[],
): T[] {
  const catOrder: Record<string, number> = { fast_food: 0, casual: 1, premium: 2 };
  return [...prices].sort((a, b) => {
    const catDiff = (catOrder[a.category] ?? 1) - (catOrder[b.category] ?? 1);
    if (catDiff !== 0) return catDiff;
    return a.price - b.price;
  });
}

export type PriceTier = "fast_food" | "casual" | "premium";

export interface PriceTierSummary {
  tier: PriceTier;
  label: string;
  count: number;
  low: number;
  high: number;
  avg: number;
}

const TIER_LABELS: Record<PriceTier, string> = {
  fast_food: "Fast food",
  casual: "Casual",
  premium: "Premium",
};

/**
 * Per-tier low / average / high for one city's sampled burgers this week.
 * Tiers with no samples are omitted; order is fast food, casual, premium.
 */
export function summarizePriceTiers(
  prices: { price: number; category: string }[],
): PriceTierSummary[] {
  const tiers: PriceTier[] = ["fast_food", "casual", "premium"];
  return tiers.flatMap((tier) => {
    const vals = prices
      .filter((p) => p.category === tier && Number.isFinite(p.price) && p.price > 0)
      .map((p) => p.price);
    if (vals.length === 0) return [];
    const sum = vals.reduce((a, b) => a + b, 0);
    return [
      {
        tier,
        label: TIER_LABELS[tier],
        count: vals.length,
        low: Math.min(...vals),
        high: Math.max(...vals),
        avg: Math.round((sum / vals.length) * 100) / 100,
      },
    ];
  });
}

export interface TierCityRank {
  slug: string;
  name: string;
  state: string;
  avg: number;
  count: number;
}

export interface TierLeaderboard {
  tier: PriceTier;
  label: string;
  /** Average of the city tier averages (cities with samples only). */
  nationalAvg: number;
  /** Cities sorted cheapest first by tier average. */
  cities: TierCityRank[];
}

/**
 * Cross-city view of each tier: which cities are cheapest and priciest for
 * fast food, casual, and premium burgers this week. Tiers with no samples
 * anywhere are omitted.
 */
export function buildTierLeaderboards(
  cities: {
    city: { slug: string; name: string; state: string };
    prices: { price: number; category: string }[];
  }[],
): TierLeaderboard[] {
  const tiers: PriceTier[] = ["fast_food", "casual", "premium"];
  return tiers.flatMap((tier) => {
    const ranks: TierCityRank[] = cities.flatMap((c) => {
      const t = summarizePriceTiers(c.prices).find((s) => s.tier === tier);
      if (!t) return [];
      return [
        {
          slug: c.city.slug,
          name: c.city.name,
          state: c.city.state,
          avg: t.avg,
          count: t.count,
        },
      ];
    });
    if (ranks.length === 0) return [];
    ranks.sort((a, b) => a.avg - b.avg);
    const nationalAvg =
      Math.round((ranks.reduce((s, r) => s + r.avg, 0) / ranks.length) * 100) /
      100;
    return [{ tier, label: TIER_LABELS[tier], nationalAvg, cities: ranks }];
  });
}

export interface CityTierStanding {
  tier: PriceTier;
  /** 1 = cheapest city for this tier. */
  rank: number;
  /** Cities with samples in this tier. */
  of: number;
  /** Average of the city tier averages across all cities. */
  nationalAvg: number;
  /** City tier avg vs the cross-city tier avg, in percent (one decimal). */
  diffPct: number;
}

/**
 * Where one city's tier averages sit against every other city this week,
 * derived from buildTierLeaderboards so it matches /rankings exactly.
 */
export function cityTierStandings(
  boards: TierLeaderboard[],
  slug: string,
): Partial<Record<PriceTier, CityTierStanding>> {
  const out: Partial<Record<PriceTier, CityTierStanding>> = {};
  for (const board of boards) {
    const idx = board.cities.findIndex((c) => c.slug === slug);
    if (idx === -1 || board.nationalAvg <= 0) continue;
    const avg = board.cities[idx].avg;
    out[board.tier] = {
      tier: board.tier,
      rank: idx + 1,
      of: board.cities.length,
      nationalAvg: board.nationalAvg,
      diffPct:
        Math.round(((avg - board.nationalAvg) / board.nationalAvg) * 1000) / 10,
    };
  }
  return out;
}

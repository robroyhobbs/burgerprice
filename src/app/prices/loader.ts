import { cache } from "react";
import { getAllCities } from "@/lib/data";
import { CHAINS } from "@/lib/chain-items";
import {
  buildChainSummaries,
  type ChainSummary,
} from "@/lib/chain-prices";
import { headerCities } from "@/lib/header-cities";
import type { CityDashboardData } from "@/lib/types";

export interface ChainPageData {
  /** Slim header list: names and current prints only. */
  header: CityDashboardData[];
  summaries: ChainSummary[];
}

/**
 * One read per request: generateMetadata and the page share it. The full
 * snapshots stay on the server; callers get summaries and a slim header list.
 */
export const loadChainPageData = cache(async (): Promise<ChainPageData> => {
  const cities = await getAllCities();
  return {
    header: headerCities(cities),
    summaries: buildChainSummaries(
      CHAINS,
      cities.map((c) => ({ city: c.city, history: c.history })),
    ),
  };
});

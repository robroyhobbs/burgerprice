import type { CityDashboardData } from "./types";

/**
 * The header ticker reads each city's name and current print, nothing else.
 * Pages that hand the header to the client slim the list first so the page
 * does not ship every city's full history in its HTML.
 */
export function headerCities(
  cities: readonly CityDashboardData[],
): CityDashboardData[] {
  return cities.map((c) => ({
    city: c.city,
    currentSnapshot: c.currentSnapshot
      ? { ...c.currentSnapshot, raw_prices: [] }
      : null,
    previousSnapshot: null,
    spotlight: null,
    history: [],
  }));
}

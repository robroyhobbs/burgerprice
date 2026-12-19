import type { BpiSnapshot, CityDashboardData } from "./types";

function withoutRawPrices(snapshot: BpiSnapshot | null): BpiSnapshot | null {
  if (!snapshot) return null;
  if (snapshot.raw_prices.length === 0) return snapshot;
  return { ...snapshot, raw_prices: [] };
}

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
    currentSnapshot: withoutRawPrices(c.currentSnapshot),
    previousSnapshot: null,
    spotlight: null,
    history: [],
  }));
}

/**
 * The candlestick chart reads weekly OHLC fields (BPI, cheapest, most
 * expensive). Restaurant rows stay on the server.
 */
export function chartCities(
  cities: readonly CityDashboardData[],
): CityDashboardData[] {
  return cities.map((c) => ({
    city: c.city,
    currentSnapshot: withoutRawPrices(c.currentSnapshot),
    previousSnapshot: null,
    spotlight: null,
    history: c.history.map((snapshot) => withoutRawPrices(snapshot)!),
  }));
}

/**
 * City profile needs this week's restaurant rows, last week's rows for the
 * same-store check, and weekly OHLC/history fields. Older restaurant rows
 * stay on the server.
 */
export function cityProfileData(data: CityDashboardData): CityDashboardData {
  const keepWeeks = new Set(
    [data.currentSnapshot?.week_of, data.previousSnapshot?.week_of]
      .filter((week): week is string => Boolean(week))
      .map((week) => week.slice(0, 10)),
  );
  return {
    city: data.city,
    currentSnapshot: data.currentSnapshot,
    previousSnapshot: data.previousSnapshot,
    spotlight: data.spotlight,
    history: data.history.map((snapshot) =>
      keepWeeks.has(snapshot.week_of.slice(0, 10))
        ? snapshot
        : withoutRawPrices(snapshot)!,
    ),
  };
}

/**
 * The cities index reads the current print and tracked-week count for the
 * New badge. Full snapshot history with restaurant rows is unused.
 */
export function indexCities(
  cities: readonly CityDashboardData[],
): CityDashboardData[] {
  return cities.map((c) => ({
    city: c.city,
    currentSnapshot: withoutRawPrices(c.currentSnapshot),
    previousSnapshot: null,
    spotlight: null,
    history: c.history.map((snapshot) => withoutRawPrices(snapshot)!),
  }));
}

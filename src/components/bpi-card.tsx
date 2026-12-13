import type { CityDashboardData, RawPrice } from "@/lib/types";
import { getRestaurantUrl } from "@/lib/restaurant-utils";
import { trackedLinkProps } from "@/lib/analytics";
import { isNewCity, trackedPrintCount } from "@/lib/city-tenure";
import { TrendArrow } from "./ui/trend-arrow";
import { BurgerSpotlight } from "./burger-spotlight";
import { NewCityBadge } from "./new-city-badge";

interface BpiCardProps {
  data: CityDashboardData;
  isWinner: boolean;
}

function findWebsite(name: string, prices: RawPrice[]): string | null {
  const match = prices.find((p) => p.restaurant === name && p.website);
  return match?.website ?? null;
}

export function BpiCard({ data, isWinner }: BpiCardProps) {
  const { city, currentSnapshot, spotlight } = data;
  const rawPrices = (currentSnapshot?.raw_prices ?? []) as RawPrice[];
  const showNew = isNewCity(trackedPrintCount(data.history));

  if (!currentSnapshot) {
    return (
      <div className="bg-white dark:bg-grill-light rounded-3xl border border-gray-200 dark:border-grill-lighter p-8 flex-1">
        <h2 className="font-headline text-2xl text-gray-400">
          {city.name}, {city.state}
        </h2>
        {showNew ? (
          <div className="mt-3">
            <NewCityBadge withNote />
          </div>
        ) : null}
        <p className="text-gray-400 mt-6">Awaiting data...</p>
      </div>
    );
  }

  return (
    <div
      className={`relative bg-white dark:bg-grill-light rounded-3xl p-8 flex-1 transition-all ${
        isWinner
          ? "border-2 border-mustard shadow-xl shadow-mustard/5 dark:shadow-mustard/10"
          : "border border-gray-200 dark:border-grill-lighter shadow-sm"
      }`}
    >
      {/* Winner badge */}
      {isWinner && (
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
          <div className="bg-gradient-to-r from-mustard to-mustard-light text-grill text-[10px] font-bold uppercase tracking-widest px-5 py-1.5 rounded-full shadow-md whitespace-nowrap">
            Higher BPI
          </div>
        </div>
      )}

      {/* City label */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="font-headline text-3xl text-ketchup dark:text-mustard leading-none">
            {city.name}
          </h2>
          <span className="text-sm text-gray-400 dark:text-gray-500 mt-1 block">
            {city.state}
          </span>
          {showNew ? (
            <div className="mt-2">
              <NewCityBadge withNote />
            </div>
          ) : null}
        </div>
        <div className="text-right">
          <span className="text-xs text-gray-400 bpi-number block">
            {formatDate(currentSnapshot.week_of)}
          </span>
          <span className="text-xs text-gray-300 dark:text-gray-600 bpi-number mt-0.5 block">
            {currentSnapshot.sample_size} restaurants
          </span>
        </div>
      </div>

      {/* BPI Score */}
      <div className="text-center py-6">
        <div className="bpi-number text-6xl md:text-7xl font-bold text-gray-900 dark:text-white leading-none tracking-tight">
          ${currentSnapshot.bpi_score.toFixed(2)}
        </div>
        <div className="mt-4">
          <TrendArrow change={currentSnapshot.change_pct} size="lg" />
        </div>
      </div>

      {/* Price range bar */}
      <div className="mt-6 mb-4">
        <div className="flex justify-between text-xs text-gray-400 uppercase tracking-wider mb-3">
          <span>Price Range</span>
        </div>
        <div className="relative h-2.5 bg-gray-100 dark:bg-grill rounded-full overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 bg-gradient-to-r from-lettuce via-mustard to-negative rounded-full"
            style={{ width: "100%" }}
          />
        </div>
      </div>

      {/* Cheapest / Most Expensive */}
      <div className="grid grid-cols-2 gap-4">
        <div className="text-center p-4 rounded-2xl bg-lettuce/5 dark:bg-lettuce/10 border border-lettuce/10">
          <div className="text-[10px] uppercase tracking-widest text-lettuce dark:text-lettuce-light font-medium mb-2">
            Cheapest
          </div>
          <div className="bpi-number text-2xl font-bold text-lettuce dark:text-lettuce-light">
            ${currentSnapshot.cheapest_price.toFixed(2)}
          </div>
          <div
            className="text-xs truncate mt-1"
            title={currentSnapshot.cheapest_restaurant}
          >
            <a
              href={getRestaurantUrl(
                currentSnapshot.cheapest_restaurant,
                city.name,
                city.state,
                findWebsite(currentSnapshot.cheapest_restaurant, rawPrices),
              )}
              target="_blank"
              rel="noopener noreferrer"
              {...trackedLinkProps("outbound_click", city.name, currentSnapshot.cheapest_restaurant)}
              className="text-gray-400 hover:text-lettuce dark:hover:text-lettuce-light transition-colors underline decoration-dotted underline-offset-2"
            >
              {currentSnapshot.cheapest_restaurant}
            </a>
          </div>
        </div>
        <div className="text-center p-4 rounded-2xl bg-negative/5 dark:bg-negative/10 border border-negative/10">
          <div className="text-[10px] uppercase tracking-widest text-negative dark:text-red-400 font-medium mb-2">
            Priciest
          </div>
          <div className="bpi-number text-2xl font-bold text-negative dark:text-red-400">
            ${currentSnapshot.most_expensive_price.toFixed(2)}
          </div>
          <div
            className="text-xs truncate mt-1"
            title={currentSnapshot.most_expensive_restaurant}
          >
            <a
              href={getRestaurantUrl(
                currentSnapshot.most_expensive_restaurant,
                city.name,
                city.state,
                findWebsite(
                  currentSnapshot.most_expensive_restaurant,
                  rawPrices,
                ),
              )}
              target="_blank"
              rel="noopener noreferrer"
              {...trackedLinkProps("outbound_click", city.name, currentSnapshot.most_expensive_restaurant)}
              className="text-gray-400 hover:text-negative dark:hover:text-red-400 transition-colors underline decoration-dotted underline-offset-2"
            >
              {currentSnapshot.most_expensive_restaurant}
            </a>
          </div>
        </div>
      </div>

      {/* Spotlight */}
      <BurgerSpotlight
        spotlight={spotlight}
        cityName={city.name}
        cityState={city.state}
        rawPrices={rawPrices}
      />
    </div>
  );
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Minimum wages for purchasing power.
 *
 * Rates, coordinates, and launch gating live in city-roster.ts.
 * `wageFor(slug, weekDate)` is the schedule lookup. `getMinimumWage` and
 * `getAllWages` are that lookup plus the launch gate, so a city with a
 * future `launchWeek` is invisible until that week (and still absent from
 * the database until the insert script is applied).
 */

import {
  isRosterCityLive,
  normalizeWeekDate,
  wageFor as rosterWageFor,
  CITY_ROSTER,
  cityBySlug,
  type WageInForce,
  type WageSource,
} from "./city-roster";

export type { WageInForce, WageSource };
export { wageFor } from "./city-roster";

export interface WageEntry {
  city: string;
  state: string;
  min_wage: number;
  source: WageSource;
  note?: string;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Date the lookup is for. Omitted, null, or "" means today (UTC).
 * A non-empty unparseable value is null so callers do not silently use today.
 */
function asOfDate(weekDate?: string | null): string | null {
  if (weekDate == null || weekDate === "") return todayISO();
  return normalizeWeekDate(weekDate);
}

function toEntry(wage: WageInForce): WageEntry {
  return {
    city: wage.city,
    state: wage.state,
    min_wage: wage.min_wage,
    source: wage.source,
    note: wage.note,
  };
}

/**
 * Wage in force for a live roster city on `weekDate`.
 * Null when the city is unknown, not yet launched, or has no rate that week.
 */
export function getMinimumWage(
  citySlug: string,
  weekDate?: string | null,
): WageEntry | null {
  const asOf = asOfDate(weekDate);
  if (!asOf) return null;
  const city = cityBySlug(citySlug);
  if (!city || !isRosterCityLive(city, asOf)) return null;
  const wage = rosterWageFor(citySlug, asOf);
  return wage ? toEntry(wage) : null;
}

/**
 * Live cities only, keyed by slug, each at the rate in force on `weekDate`.
 * Cities waiting on `launchWeek` are omitted until that date.
 */
export function getAllWages(
  weekDate?: string | null,
): Record<string, WageEntry> {
  const asOf = asOfDate(weekDate);
  if (!asOf) return {};
  const wages: Record<string, WageEntry> = {};
  for (const city of CITY_ROSTER) {
    if (!isRosterCityLive(city, asOf)) continue;
    const wage = rosterWageFor(city.slug, asOf);
    if (wage) wages[city.slug] = toEntry(wage);
  }
  return wages;
}

/**
 * Single source for each Burger Price Index city's name, state, slug,
 * coordinates, and minimum wage.
 *
 * The original ten cities are readable now. The next ten carry
 * `launchWeek: "2026-12-14"` and stay out of wage lookups until that week.
 * They are not in the database until `scripts/insert-roster-cities.ts --apply`
 * (that script defaults to dry-run and this module never writes a row).
 *
 * `wageFor(slug, weekDate)` picks the schedule entry in force for that week:
 * the latest effective date on or before the week. Weeks before the first
 * entry have no wage. Historical weeks keep the rate this index already
 * published; July 1, 2026 corrections are later entries, not replacements.
 */

export type WageSource = "city" | "state" | "federal";

/** One minimum-wage rate and the date it takes effect (inclusive). */
export interface WageScheduleEntry {
  /** ISO date, YYYY-MM-DD. Compared lexicographically. */
  effective: string;
  minWage: number;
  source: WageSource;
  note?: string;
}

export interface RosterCity {
  name: string;
  state: string;
  slug: string;
  lat: number;
  lng: number;
  /**
   * First date wage lookups may return this city. Omit for a city that is
   * already live. A week before this date is treated as not yet launched.
   */
  launchWeek?: string;
  /**
   * Hard off switch. `false` hides the city from lookups regardless of date.
   * Prefer `launchWeek` for the cities waiting on a database insert.
   */
  active?: boolean;
  wages: readonly WageScheduleEntry[];
}

export interface WageInForce {
  slug: string;
  city: string;
  state: string;
  min_wage: number;
  source: WageSource;
  /** Effective date of the schedule entry that won. */
  effective: string;
  note?: string;
}

/**
 * First week already on the public tape (2025-12-22) must still resolve.
 * Rates whose statutory start is later than that week use an earlier
 * effective date at the same dollar amount, so tracked history does not
 * drop a wage the index has always applied.
 */
const INDEX_HISTORY = "2025-01-01";

export const CITY_ROSTER: readonly RosterCity[] = [
  {
    name: "New York",
    state: "NY",
    slug: "new-york-ny",
    lat: 40.7128,
    lng: -74.006,
    // NYC $17.00 is the Jan 1, 2026 rate; upstate NY is $16.00.
    // https://www.ny.gov/new-york-state-minimum-wage
    wages: [
      {
        effective: INDEX_HISTORY,
        minWage: 17.0,
        source: "city",
        note: "NYC rate, upstate NY is $16.00",
      },
    ],
  },
  {
    name: "Los Angeles",
    state: "CA",
    slug: "los-angeles-ca",
    lat: 34.0522,
    lng: -118.2437,
    // https://wagesla.lacity.gov/
    wages: [
      {
        effective: "2025-07-01",
        minWage: 17.87,
        source: "city",
        note: "CPI-adjusted annually",
      },
      {
        // July 1, 2026 citywide rate, Office of Wage Standards.
        effective: "2026-07-01",
        minWage: 18.42,
        source: "city",
        note: "CPI-adjusted annually",
      },
    ],
  },
  {
    name: "Chicago",
    state: "IL",
    slug: "chicago-il",
    lat: 41.8781,
    lng: -87.6298,
    // https://www.chicago.gov/city/en/depts/bacp/supp_info/minimumwageinformation.html
    wages: [
      {
        effective: "2025-07-01",
        minWage: 16.6,
        source: "city",
        note: "4+ employees",
      },
      {
        // July 1, 2026 rate for employers with 4 or more employees.
        effective: "2026-07-01",
        minWage: 17.05,
        source: "city",
        note: "4+ employees",
      },
    ],
  },
  {
    name: "San Francisco",
    state: "CA",
    slug: "san-francisco-ca",
    lat: 37.7749,
    lng: -122.4194,
    // https://www.sf.gov/information--minimum-wage-ordinance
    // $16.99 is the July 1, 2022 rate this index kept publishing. The
    // 2023–2025 CPI steps were not stored; weeks before 2026-07-01 stay
    // on $16.99. $19.61 is the July 1, 2026 rate.
    wages: [
      {
        effective: "2022-07-01",
        minWage: 16.99,
        source: "city",
        note: "CPI-adjusted annually",
      },
      {
        effective: "2026-07-01",
        minWage: 19.61,
        source: "city",
        note: "CPI-adjusted annually",
      },
    ],
  },
  {
    name: "Seattle",
    state: "WA",
    slug: "seattle-wa",
    lat: 47.6062,
    lng: -122.3321,
    // 2026 large-employer rate is $21.30 as of Jan 1, 2026.
    // https://www.seattle.gov/laborstandards/ordinances/minimum-wage
    wages: [
      {
        effective: INDEX_HISTORY,
        minWage: 21.3,
        source: "city",
        note: "Highest city rate in the US",
      },
    ],
  },
  {
    name: "Boston",
    state: "MA",
    slug: "boston-ma",
    lat: 42.3601,
    lng: -71.0589,
    // Massachusetts $15.00 since Jan 1, 2023.
    // https://www.mass.gov/info-details/massachusetts-law-about-minimum-wage
    wages: [
      {
        effective: "2023-01-01",
        minWage: 15.0,
        source: "state",
      },
    ],
  },
  {
    name: "Austin",
    state: "TX",
    slug: "austin-tx",
    lat: 30.2672,
    lng: -97.7431,
    // Texas preempts a city rate. Federal minimum since July 24, 2009.
    // https://www.dol.gov/agencies/whd/minimum-wage
    wages: [
      {
        effective: "2009-07-24",
        minWage: 7.25,
        source: "federal",
        note: "TX state preemption law",
      },
    ],
  },
  {
    name: "Nashville",
    state: "TN",
    slug: "nashville-tn",
    lat: 36.1627,
    lng: -86.7816,
    // Tennessee preempts a city rate. Federal minimum since July 24, 2009.
    // https://www.dol.gov/agencies/whd/minimum-wage
    wages: [
      {
        effective: "2009-07-24",
        minWage: 7.25,
        source: "federal",
        note: "TN state preemption law",
      },
    ],
  },
  {
    name: "Portland",
    state: "OR",
    slug: "portland-or",
    lat: 45.5152,
    lng: -122.6784,
    // https://www.oregon.gov/boli/workers/pages/minimum-wage.aspx
    // https://www.oregon.gov/boli/workers/pages/minimum-wage-schedule.aspx
    // $15.45 is the July 1, 2023 Portland-metro rate this index kept
    // publishing (2024 was $15.95, 2025 was $16.30). Weeks before
    // 2026-07-01 stay on $15.45. $16.80 is the July 1, 2026 metro rate.
    wages: [
      {
        effective: "2023-07-01",
        minWage: 15.45,
        source: "city",
        note: "Portland metro area rate",
      },
      {
        effective: "2026-07-01",
        minWage: 16.8,
        source: "city",
        note: "Portland metro area rate",
      },
    ],
  },
  {
    name: "New Orleans",
    state: "LA",
    slug: "new-orleans-la",
    lat: 29.9511,
    lng: -90.0715,
    // Louisiana has no state rate above the federal minimum.
    // https://www.dol.gov/agencies/whd/minimum-wage
    wages: [
      {
        effective: "2009-07-24",
        minWage: 7.25,
        source: "federal",
      },
    ],
  },

  // Not readable until launchWeek, and not inserted by this change.
  {
    name: "Dallas",
    state: "TX",
    slug: "dallas-tx",
    lat: 32.7767,
    lng: -96.797,
    launchWeek: "2026-12-14",
    // Texas preempts a city rate. https://www.dol.gov/agencies/whd/minimum-wage
    wages: [
      {
        effective: "2009-07-24",
        minWage: 7.25,
        source: "federal",
        note: "TX state preemption law",
      },
    ],
  },
  {
    name: "Houston",
    state: "TX",
    slug: "houston-tx",
    lat: 29.7604,
    lng: -95.3698,
    launchWeek: "2026-12-14",
    wages: [
      {
        effective: "2009-07-24",
        minWage: 7.25,
        source: "federal",
        note: "TX state preemption law",
      },
    ],
  },
  {
    name: "Atlanta",
    state: "GA",
    slug: "atlanta-ga",
    lat: 33.749,
    lng: -84.388,
    launchWeek: "2026-12-14",
    // Georgia preempts a city rate. https://www.dol.gov/agencies/whd/minimum-wage
    wages: [
      {
        effective: "2009-07-24",
        minWage: 7.25,
        source: "federal",
        note: "GA state preemption law",
      },
    ],
  },
  {
    name: "Miami",
    state: "FL",
    slug: "miami-fl",
    lat: 25.7617,
    lng: -80.1918,
    launchWeek: "2026-12-14",
    // Florida state rate reaches $15.00 on Sept 30, 2026. No city rate.
    // http://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=0400-0499/0448/Sections/0448.110.html
    wages: [
      {
        effective: "2026-09-30",
        minWage: 15.0,
        source: "state",
      },
    ],
  },
  {
    name: "Phoenix",
    state: "AZ",
    slug: "phoenix-az",
    lat: 33.4484,
    lng: -112.074,
    launchWeek: "2026-12-14",
    // Arizona state rate, Jan 1, 2026. Phoenix has no higher city rate.
    // https://www.azica.gov/labor-minimum-wage-main-page
    wages: [
      {
        effective: "2026-01-01",
        minWage: 15.15,
        source: "state",
      },
    ],
  },
  {
    name: "Philadelphia",
    state: "PA",
    slug: "philadelphia-pa",
    lat: 39.9526,
    lng: -75.1652,
    launchWeek: "2026-12-14",
    // Pennsylvania stays at the federal minimum. https://www.dol.gov/agencies/whd/minimum-wage
    wages: [
      {
        effective: "2009-07-24",
        minWage: 7.25,
        source: "federal",
        note: "PA state rate equals the federal minimum",
      },
    ],
  },
  {
    name: "Washington",
    state: "DC",
    slug: "washington-dc",
    lat: 38.9072,
    lng: -77.0369,
    launchWeek: "2026-12-14",
    // District minimum wage, July 1, 2026.
    // https://does.dc.gov/service/office-wage-hour-compliance
    wages: [
      {
        effective: "2026-07-01",
        minWage: 18.4,
        source: "city",
        note: "District of Columbia minimum wage",
      },
    ],
  },
  {
    name: "Denver",
    state: "CO",
    slug: "denver-co",
    lat: 39.7392,
    lng: -104.9903,
    launchWeek: "2026-12-14",
    // https://www.denvergov.org/Government/Agencies-Departments-Offices/Agencies-Departments-Offices-Directory/Auditors-Office/Denver-Labor/Citywide-Minimum-Wage/Minimum-Wage
    wages: [
      {
        effective: "2026-01-01",
        minWage: 19.29,
        source: "city",
      },
      {
        effective: "2027-01-01",
        minWage: 19.84,
        source: "city",
      },
    ],
  },
  {
    name: "Minneapolis",
    state: "MN",
    slug: "minneapolis-mn",
    lat: 44.9778,
    lng: -93.265,
    launchWeek: "2026-12-14",
    // https://minimumwage.minneapolismn.gov/
    wages: [
      {
        effective: "2026-01-01",
        minWage: 16.37,
        source: "city",
      },
      {
        effective: "2027-01-01",
        minWage: 17.02,
        source: "city",
      },
    ],
  },
  {
    name: "San Diego",
    state: "CA",
    slug: "san-diego-ca",
    lat: 32.7157,
    lng: -117.1611,
    launchWeek: "2026-12-14",
    // https://www.sandiego.gov/olse/minimum-wage/earned-sick-leave
    wages: [
      {
        effective: "2026-01-01",
        minWage: 17.75,
        source: "city",
      },
      {
        effective: "2027-01-01",
        minWage: 18.35,
        source: "city",
      },
    ],
  },
];

const DATE_PREFIX = /^(\d{4}-\d{2}-\d{2})/;

const rosterBySlug = new Map<string, RosterCity>();
for (const city of CITY_ROSTER) {
  if (rosterBySlug.has(city.slug)) {
    throw new Error(`Duplicate roster slug: ${city.slug}`);
  }
  rosterBySlug.set(city.slug, city);
}

/** First 10 characters when they are an ISO date, including a timestamp prefix. */
export function normalizeWeekDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = DATE_PREFIX.exec(value);
  return match ? match[1] : null;
}

export function cityBySlug(slug: string): RosterCity | null {
  return rosterBySlug.get(slug) ?? null;
}

/**
 * True when lookups may return this city for `asOf`.
 * `active: false` always hides it. A future `launchWeek` hides it until that date.
 */
export function isRosterCityLive(city: RosterCity, asOf: string): boolean {
  if (city.active === false) return false;
  if (city.launchWeek && asOf < city.launchWeek) return false;
  return true;
}

/**
 * Cities the collector should print for `weekOf`: every listed city except a
 * roster city that is switched off or whose launchWeek is after `weekOf`.
 * A slug that is not on the roster is kept (the roster never hides it).
 * Health's expected_cities uses the same rule.
 */
export function liveCitiesForWeek<T extends { slug: string }>(
  cities: readonly T[],
  weekOf: string,
): T[] {
  return cities.filter((city) => {
    const roster = cityBySlug(city.slug);
    return roster ? isRosterCityLive(roster, weekOf) : true;
  });
}

/**
 * Wage in force for `slug` on `weekDate`.
 * Ignores launch gating — callers that list cities use `isRosterCityLive`.
 * Returns null for an unknown slug, an unparseable date, or a week before
 * the first schedule entry.
 */
export function wageFor(
  slug: string,
  weekDate: string | null | undefined,
): WageInForce | null {
  const week = normalizeWeekDate(weekDate);
  if (!week) return null;
  const city = rosterBySlug.get(slug);
  if (!city) return null;

  let chosen: WageScheduleEntry | null = null;
  for (const entry of city.wages) {
    if (entry.effective > week) continue;
    if (!chosen || entry.effective >= chosen.effective) chosen = entry;
  }
  if (!chosen) return null;

  return {
    slug: city.slug,
    city: city.name,
    state: city.state,
    min_wage: chosen.minWage,
    source: chosen.source,
    effective: chosen.effective,
    note: chosen.note,
  };
}

/**
 * Print roster slugs that should collect for a week (YYYY-MM-DD).
 * Used by the weekly backup workflow when /api/health has no slug list.
 *
 *   node --import ./src/lib/register-ts-hook.mjs scripts/print-live-city-slugs.mjs 2026-12-21
 */
import { CITY_ROSTER, isRosterCityLive } from "../src/lib/city-roster.ts";

const week = (process.argv[2] ?? "").trim();
if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) {
  console.error("usage: print-live-city-slugs.mjs YYYY-MM-DD");
  process.exit(1);
}

for (const city of CITY_ROSTER) {
  if (isRosterCityLive(city, week)) console.log(city.slug);
}

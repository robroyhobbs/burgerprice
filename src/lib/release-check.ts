import { CITY_ROSTER, liveCitiesForWeek } from "./city-roster";

export function completeRelease(week:string, cities:readonly {slug:string;bpi:number}[]) {
  const expected = liveCitiesForWeek(CITY_ROSTER,week);
  const slugs = new Set(cities.map(c=>c.slug));
  return expected.length>0 && cities.length===expected.length &&
    expected.every(c=>slugs.has(c.slug)) &&
    cities.every(c=>Number.isFinite(c.bpi)&&c.bpi>0);
}

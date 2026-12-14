/**
 * Header coverage for a possibly partial week: the latest printed week across
 * the board, and only the cities that printed in it. Cities still on last
 * week's print are left out of the count and the ticker, so the header
 * matches the national average (which also only uses printed cities).
 */
export interface HeaderCityLike {
  currentSnapshot?: { week_of: string } | null;
}

export function headerCoverage<T extends HeaderCityLike>(
  cities: readonly T[],
): { latestWeek: string | null; printed: T[] } {
  let latestWeek: string | null = null;
  for (const city of cities) {
    const week = city.currentSnapshot?.week_of?.slice(0, 10);
    if (week && (latestWeek === null || week > latestWeek)) latestWeek = week;
  }
  if (latestWeek === null) return { latestWeek: null, printed: [...cities] };
  const printed = cities.filter(
    (city) => city.currentSnapshot?.week_of?.slice(0, 10) === latestWeek,
  );
  return { latestWeek, printed };
}

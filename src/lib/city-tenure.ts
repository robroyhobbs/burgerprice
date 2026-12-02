import {
  selectTrackedPrints,
  SINCE_TRACKING_RANK_MIN_PRINTS,
  type SnapshotLike,
} from "./city-readout";

/**
 * A city is New until it has a long enough tape to rank on Since Tracking
 * Began. Records, streaks, the 4-week average, and the rank range keep
 * their own thresholds (8 prior weeks, 2, 4, and 3).
 */
export const NEW_CITY_PRINTS = SINCE_TRACKING_RANK_MIN_PRINTS;

export const NEW_CITY_NOTE =
  "Records and long-run stats unlock after 8 weekly prints.";

export function trackedPrintCount(
  history: readonly SnapshotLike[] | null | undefined,
): number {
  return selectTrackedPrints(history).length;
}

/** True when the city has fewer than 8 tracked prints. */
export function isNewCity(printCount: number): boolean {
  return printCount < NEW_CITY_PRINTS;
}

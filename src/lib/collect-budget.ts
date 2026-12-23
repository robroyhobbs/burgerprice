/**
 * Collect has to finish inside the request limit (Cloud Run, or Vercel
 * Hobby at 300s). LLM calls are capped on their own; this budget stops the
 * loop from starting another city once the run is already close to that limit.
 */
export const COLLECT_FETCH_TIMEOUT_MS = 90_000;

/** Do not start a new city once the run has been going this long. */
export const COLLECT_TIME_BUDGET_MS = 780_000;

/**
 * Vercel Hobby hard-kills a function at 300s. Stop starting cities early
 * enough to record the run and return before that kill.
 */
export const VERCEL_COLLECT_TIME_BUDGET_MS = 230_000;

/** Time budget for this process: 230s on Vercel, otherwise the long-run cap. */
export function collectTimeBudgetMs(
  env: NodeJS.ProcessEnv = process.env,
): number {
  return env.VERCEL === "1"
    ? VERCEL_COLLECT_TIME_BUDGET_MS
    : COLLECT_TIME_BUDGET_MS;
}

export const COLLECT_BUDGET_ERROR =
  "Stopped before start: collect time budget reached";

/**
 * Cities missing this week's snapshot go first so a budget stop fails the
 * ones that still need a print, not the ones already on the tape.
 * Relative order inside each group is preserved.
 */
export function orderCollectCities<T>(
  cities: readonly T[],
  hasSnapshot: (city: T) => boolean,
): T[] {
  const missing: T[] = [];
  const present: T[] = [];
  for (const city of cities) {
    if (hasSnapshot(city)) present.push(city);
    else missing.push(city);
  }
  return [...missing, ...present];
}

export type CollectCityAction = "existing" | "start" | "failed";

/**
 * `elapsedMs` is how long the run has already been going, before this city.
 * Once the budget is hit, later missing cities are failed and not started.
 * A city that already has this week's snapshot is recorded as existing
 * either way — that check does not start a Vertex call.
 */
export function nextCollectAction(
  hasSnapshot: boolean,
  elapsedMs: number,
  alreadyStopped: boolean,
  budgetMs = COLLECT_TIME_BUDGET_MS,
): CollectCityAction {
  if (hasSnapshot) return "existing";
  if (alreadyStopped || elapsedMs >= budgetMs) return "failed";
  return "start";
}

/** Pause between cities so 20 cities don't burst the Vertex per-minute quota. */
export const COLLECT_CITY_SPACING_MS = 3_000;

/** Cooldown before retrying rate-limited cities (crosses a quota minute). */
export const COLLECT_RETRY_COOLDOWN_MS = 45_000;

/** Rough worst case for one city on the retry pass (research + spotlight). */
export const COLLECT_RETRY_CITY_ESTIMATE_MS = 60_000;

/**
 * Run the rate-limit retry pass only if the cooldown plus at least one city
 * fits in the remaining budget. Remaining cities are still budget-checked
 * one by one.
 */
export function shouldRunRetryPass(
  elapsedMs: number,
  rateLimitedCount: number,
  budgetMs = COLLECT_TIME_BUDGET_MS,
): boolean {
  if (rateLimitedCount <= 0) return false;
  return (
    elapsedMs + COLLECT_RETRY_COOLDOWN_MS + COLLECT_RETRY_CITY_ESTIMATE_MS <=
    budgetMs
  );
}

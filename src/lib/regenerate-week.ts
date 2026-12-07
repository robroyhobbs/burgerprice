/**
 * Force-regenerate one week's newsletter edition and market report from the
 * snapshots already stored for that week. Writes only `newsletters` and
 * `market_reports`. It never reads subscribers and never sends email:
 * sending stays with /api/cron/newsletter and its NEWSLETTER_SEND_ENABLED gate.
 */
import type { CollectStore, WeekSnapshotRow } from "./collect-store";
import type { MarketFactor } from "./types";
import { likeForLikeNationalChange } from "./national";

export const WEEK_RE = /^\d{4}-\d{2}-\d{2}$/;

export type RegenerateDeps = {
  store: Pick<
    CollectStore,
    | "listCities"
    | "listWeekSnapshots"
    | "latestPriorWeek"
    | "listWeekScores"
    | "upsertMarketReport"
    | "replaceNewsletter"
  >;
  generateMarketReport: (data: {
    cities: WeekSnapshotRow[];
  }) => Promise<{ headline: string; summary: string; factors: MarketFactor[] }>;
  generateNewsletter: (data: {
    cities: WeekSnapshotRow[];
    weekOf: string;
    nationalChangePct?: number | null;
  }) => Promise<{ headline: string }>;
  sleep?: (ms: number) => Promise<void>;
};

export type RegenerateResult = {
  status: "regenerated" | "dry_run" | "incomplete" | "partial_failure";
  week_of: string;
  cities_in_week: number;
  cities_total: number;
  missing: string[];
  national_change_pct: number | null;
  market_report: "regenerated" | "skipped" | "failed";
  newsletter: "regenerated" | "skipped" | "failed";
  headline?: string;
  market_headline?: string;
  errors?: Record<string, string>;
};

async function withRetry<T>(fn: () => Promise<T>, sleep: (ms: number) => Promise<void>): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < 2) await sleep(5000 * (attempt + 1));
    }
  }
  throw lastErr;
}

export async function regenerateWeek(
  weekOf: string,
  opts: { dryRun: boolean; allowPartial?: boolean },
  deps: RegenerateDeps,
): Promise<RegenerateResult> {
  if (!WEEK_RE.test(weekOf)) throw new Error("week_of must be YYYY-MM-DD");
  const sleep = deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const { store } = deps;

  const [allCities, snapshots] = await Promise.all([
    store.listCities(),
    store.listWeekSnapshots(weekOf),
  ]);
  const present = new Set(snapshots.map((s) => s.slug));
  const missing = allCities.map((c) => c.slug).filter((slug) => !present.has(slug)).sort();

  let nationalChangePct: number | null = null;
  const priorWeek = await store.latestPriorWeek(weekOf);
  if (priorWeek) {
    const prior = await store.listWeekScores(priorWeek);
    const bySlug = new Map<string, { week_of: string; bpi_score: number }[]>();
    for (const row of prior) bySlug.set(row.slug, [{ week_of: priorWeek, bpi_score: row.bpi }]);
    for (const row of snapshots) {
      const h = bySlug.get(row.slug) ?? [];
      h.push({ week_of: weekOf, bpi_score: row.bpi });
      bySlug.set(row.slug, h);
    }
    nationalChangePct = likeForLikeNationalChange(
      Array.from(bySlug.entries()).map(([slug, history]) => ({ slug, history })),
    );
  }

  const base = {
    week_of: weekOf,
    cities_in_week: snapshots.length,
    cities_total: allCities.length,
    missing,
    national_change_pct: nationalChangePct,
  };

  if (snapshots.length < 2 || (missing.length > 0 && !opts.allowPartial)) {
    return { ...base, status: "incomplete", market_report: "skipped", newsletter: "skipped" };
  }
  if (opts.dryRun) {
    return { ...base, status: "dry_run", market_report: "skipped", newsletter: "skipped" };
  }

  const errors: Record<string, string> = {};
  let market: RegenerateResult["market_report"] = "failed";
  let marketHeadline: string | undefined;
  try {
    const report = await withRetry(() => deps.generateMarketReport({ cities: snapshots }), sleep);
    await store.upsertMarketReport({
      week_of: weekOf,
      headline: report.headline,
      summary: report.summary,
      factors: report.factors,
    });
    market = "regenerated";
    marketHeadline = report.headline;
  } catch (err) {
    errors.market_report = (err instanceof Error ? err.message : String(err)).slice(0, 300);
  }

  let newsletter: RegenerateResult["newsletter"] = "failed";
  let headline: string | undefined;
  try {
    const edition = await withRetry(
      () => deps.generateNewsletter({ cities: snapshots, weekOf, nationalChangePct }),
      sleep,
    );
    await store.replaceNewsletter({ week_of: weekOf, headline: edition.headline, sections: edition });
    newsletter = "regenerated";
    headline = edition.headline;
  } catch (err) {
    errors.newsletter = (err instanceof Error ? err.message : String(err)).slice(0, 300);
  }

  const ok = market === "regenerated" && newsletter === "regenerated";
  return {
    ...base,
    status: ok ? "regenerated" : "partial_failure",
    market_report: market,
    newsletter,
    headline,
    market_headline: marketHeadline,
    ...(ok ? {} : { errors }),
  };
}

/**
 * Query-string modes for GET /api/cron/collect.
 *
 * Full weekly collect is the default. `slug` / `city` collect one market.
 * `skip_finalize` writes snapshots without generating the week's edition.
 * `finalize_only` generates purchasing power, the market report, industry
 * news, and the newsletter edition from snapshots already stored.
 */

export type CollectQuery = {
  dry: boolean;
  slug: string | null;
  skipFinalize: boolean;
  finalizeOnly: boolean;
};

export type CollectQueryError = {
  error: string;
};

function flag(value: string | null): boolean {
  return value === "1" || value === "true";
}

export function isCollectQueryError(
  value: CollectQuery | CollectQueryError,
): value is CollectQueryError {
  return "error" in value;
}

export function parseCollectQuery(
  params: URLSearchParams,
): CollectQuery | CollectQueryError {
  const dry = flag(params.get("dry"));
  const slugRaw = (params.get("slug") ?? params.get("city") ?? "").trim();
  const slug = slugRaw.length > 0 ? slugRaw : null;
  const skipFinalize = flag(params.get("skip_finalize"));
  const finalizeOnly = flag(params.get("finalize_only"));

  if (finalizeOnly && dry) {
    return { error: "finalize_only cannot be combined with dry" };
  }
  if (finalizeOnly && slug) {
    return { error: "finalize_only cannot be combined with slug or city" };
  }
  if (finalizeOnly && skipFinalize) {
    return { error: "finalize_only cannot be combined with skip_finalize" };
  }
  if (dry && !slug) {
    return { error: "dry=1 requires slug" };
  }

  return { dry, slug, skipFinalize, finalizeOnly };
}

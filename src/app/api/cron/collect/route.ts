import { completeRelease } from "@/lib/release-check";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { calculateBpi, calculateChange, findExtremes } from "@/lib/bpi";
import {
  researchBurgerPrices,
  generateMarketReport,
  generateSpotlight,
  generateIndustryNews,
  generateNewsletter,
} from "@/lib/deepseek";
import { createCollectStore, type CollectStore } from "@/lib/collect-store";
import { isRateLimitError, resolveLlmProvider, takeLlmFallbackUsed } from "@/lib/llm";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { recordCollectRun } from "@/lib/collect-runs";
import { burgersPerHour } from "@/lib/purchasing-power-rank";
import {
  COLLECT_BUDGET_ERROR,
  COLLECT_CITY_SPACING_MS,
  COLLECT_RETRY_COOLDOWN_MS,
  collectTimeBudgetMs,
  nextCollectAction,
  orderCollectCities,
  shouldRunRetryPass,
} from "@/lib/collect-budget";
import { isCollectQueryError, parseCollectQuery } from "@/lib/collect-query";
import { likeForLikeNationalChange } from "@/lib/national";
import { liveCitiesForWeek } from "@/lib/city-roster";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

type CollectedCity = {
  id: string;
  slug: string;
  name: string;
  state: string;
  bpi: number;
  change: number | null;
  cheapest: { restaurant: string; price: number };
  mostExpensive: { restaurant: string; price: number };
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let aiProvider: string;
  try {
    aiProvider = resolveLlmProvider();
  } catch (err) {
    return NextResponse.json(
      {
        error: "LLM not configured",
        detail: err instanceof Error ? err.message : "unknown",
      },
      { status: 500 },
    );
  }

  const parsed = parseCollectQuery(request.nextUrl.searchParams);
  if (isCollectQueryError(parsed)) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const startedAt = Date.now();
  const budgetMs = collectTimeBudgetMs();
  try {
    const store = await createCollectStore();
    const cities = await store.listCities();
    if (!cities || cities.length === 0) {
      return NextResponse.json(
        { error: "No cities configured" },
        { status: 500 },
      );
    }

    const weekOf = getMonday(new Date()).toISOString().split("T")[0];

    if (parsed.dry) {
      const slug = parsed.slug ?? "";
      const city = cities.find((row) => row.slug === slug);
      if (!city) {
        return NextResponse.json(
          { error: `No city with slug ${slug}` },
          { status: 404 },
        );
      }
      const prices = await researchBurgerPrices(city.name, city.state, city.slug);
      if (prices.length === 0) {
        return NextResponse.json(
          {
            dry_run: true,
            wrote: false,
            slug,
            week_of: weekOf,
            error: "LLM returned no usable prices",
          },
          { status: 502 },
        );
      }
      const bpiScore = calculateBpi(prices);
      const extremes = findExtremes(prices);
      const prevBpi = await store.getPrevBpi(city.id, weekOf);
      const changePct = calculateChange(bpiScore, prevBpi);
      return NextResponse.json({
        dry_run: true,
        wrote: false,
        slug,
        city: city.name,
        state: city.state,
        week_of: weekOf,
        snapshot: {
          bpi_score: bpiScore,
          change_pct: changePct,
          cheapest_price: extremes.cheapest.price,
          cheapest_restaurant: extremes.cheapest.restaurant,
          most_expensive_price: extremes.mostExpensive.price,
          most_expensive_restaurant: extremes.mostExpensive.restaurant,
          avg_price:
            Math.round(
              (prices.reduce((sum, price) => sum + price.price, 0) / prices.length) *
                100,
            ) / 100,
          sample_size: prices.length,
          raw_prices: prices,
        },
      });
    }

    // Roster cities before their launchWeek are not collected (a manual or
    // early run can't print them into an earlier week).
    const liveCities = liveCitiesForWeek(cities, weekOf);

    if (parsed.finalizeOnly) {
      return finalizeWeek({
        store,
        liveCities,
        weekOf,
        aiProvider,
        startedAt,
      });
    }

    let targetCities = liveCities;
    if (parsed.slug) {
      const match = liveCities.find((row) => row.slug === parsed.slug);
      if (!match) {
        const known = cities.find((row) => row.slug === parsed.slug);
        return NextResponse.json(
          {
            error: known
              ? `City ${parsed.slug} is not live for week ${weekOf}`
              : `No city with slug ${parsed.slug}`,
          },
          { status: known ? 400 : 404 },
        );
      }
      targetCities = [match];
    }

    const results: Record<string, number> = {};
    const errors: Record<string, string> = {};
    const fallbacks: Record<string, string> = {};
    const collectedCities: CollectedCity[] = [];

    const presence = new Map<string, boolean>();
    for (const city of targetCities) {
      presence.set(city.id, await store.hasSnapshot(city.id, weekOf));
    }
    const ordered = orderCollectCities(
      targetCities,
      (city) => presence.get(city.id) === true,
    );
    let budgetStopped = false;

    const collectCity = async (city: (typeof ordered)[number]) => {
      takeLlmFallbackUsed();
      try {
        const prices = await researchBurgerPrices(city.name, city.state, city.slug);
        if (prices.length === 0) {
          results[city.slug] = 0; // No prices returned
          errors[city.slug] = "LLM returned no usable prices";
          console.error(`collect ${weekOf} ${city.slug}: no usable prices`);
          return;
        }

        const bpiScore = calculateBpi(prices);
        const extremes = findExtremes(prices);
        const prevBpi = await store.getPrevBpi(city.id, weekOf);
        const changePct = calculateChange(bpiScore, prevBpi);

        await store.insertSnapshot({
          city_id: city.id,
          week_of: weekOf,
          bpi_score: bpiScore,
          change_pct: changePct,
          cheapest_price: extremes.cheapest.price,
          cheapest_restaurant: extremes.cheapest.restaurant,
          most_expensive_price: extremes.mostExpensive.price,
          most_expensive_restaurant: extremes.mostExpensive.restaurant,
          avg_price:
            Math.round(
              (prices.reduce((s, p) => s + p.price, 0) / prices.length) * 100,
            ) / 100,
          sample_size: prices.length,
          raw_prices: prices,
        });

        // The snapshot is the print. A spotlight failure (often a 429 right
        // after the research call) or a tight Vercel time budget must not mark
        // a printed city as failed or push the request past the 300s kill.
        if (Date.now() - startedAt < budgetMs) {
          try {
            const spotlight = await generateSpotlight(city.name, city.state, prices);
            const match = prices.some(p => p.restaurant === spotlight.restaurantName &&
              p.burger === spotlight.burgerName && p.price === spotlight.price);
            if (match) {
              await store.insertSpotlight({
                city_id: city.id,
                week_of: weekOf,
                restaurant_name: spotlight.restaurantName,
                burger_name: spotlight.burgerName,
                price: spotlight.price,
                description: spotlight.description,
              });
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            console.error(`collect ${weekOf} ${city.slug} spotlight skipped: ${msg.slice(0, 300)}`);
          }
        } else {
          console.warn(`collect ${weekOf} ${city.slug} spotlight skipped: time budget reached (${Date.now() - startedAt}ms)`);
        }

        results[city.slug] = bpiScore;
        collectedCities.push({
          id: city.id,
          slug: city.slug,
          name: city.name,
          state: city.state,
          bpi: bpiScore,
          change: changePct,
          cheapest: {
            restaurant: extremes.cheapest.restaurant,
            price: extremes.cheapest.price,
          },
          mostExpensive: {
            restaurant: extremes.mostExpensive.restaurant,
            price: extremes.mostExpensive.price,
          },
        });

        delete errors[city.slug];
        const servedBy = takeLlmFallbackUsed();
        if (servedBy) fallbacks[city.slug] = servedBy;
        revalidatePath(`/cities/${city.slug}`);
      } catch (err) {
        results[city.slug] = -2; // Error
        const msg = err instanceof Error ? err.message : String(err);
        errors[city.slug] = msg.slice(0, 300);
        console.error(`collect ${weekOf} ${city.slug} failed: ${msg.slice(0, 1000)}`);
      }
    };

    let started = 0;
    for (const city of ordered) {
      const action = nextCollectAction(
        presence.get(city.id) === true,
        Date.now() - startedAt,
        budgetStopped,
        budgetMs,
      );
      if (action === "existing") {
        results[city.slug] = -1; // Already exists
        continue;
      }
      if (action === "failed") {
        budgetStopped = true;
        results[city.slug] = -2;
        errors[city.slug] = COLLECT_BUDGET_ERROR;
        continue;
      }
      // Space Vertex calls out so a 20-city run stays under the per-minute quota.
      if (started > 0) await sleep(COLLECT_CITY_SPACING_MS);
      started++;
      await collectCity(city);
    }

    // Second pass: cities that hit the quota get one more try after a cooldown
    // that crosses into a new per-minute window, if the budget allows.
    const rateLimited = ordered.filter(
      (city) => results[city.slug] === -2 && isRateLimitError(errors[city.slug]),
    );
    if (
      rateLimited.length > 0 &&
      shouldRunRetryPass(Date.now() - startedAt, rateLimited.length, budgetMs)
    ) {
      console.log(
        `collect ${weekOf}: retrying ${rateLimited.length} rate-limited cities after cooldown`,
      );
      await sleep(COLLECT_RETRY_COOLDOWN_MS);
      for (const [i, city] of rateLimited.entries()) {
        if (Date.now() - startedAt >= budgetMs) break;
        if (i > 0) await sleep(COLLECT_CITY_SPACING_MS);
        await collectCity(city);
      }
    }

    let newsletterStatus = "skipped";
    let ppStatus = "skipped";
    if (!parsed.skipFinalize) {
      const finalized = await runWeekFinalization({
        store,
        weekOf,
        cities: await citiesFromWeekSnapshots(store, liveCities, weekOf),
        skipNewsIfPresent: false,
      });
      newsletterStatus = finalized.newsletterStatus;
      ppStatus = finalized.ppStatus;
    }

    revalidatePath("/");
    revalidatePath("/cities");

    const existing = Object.values(results).filter((v) => v === -1).length;
    // Nothing written and nothing already there means the week did NOT land.
    // Return 502 so Cloud Scheduler records a failure (and retries) instead of "Success".
    const landed = collectedCities.length + existing;
    const runStatus =
      landed === 0 ? "failed" : landed < targetCities.length ? "partial" : "ok";

    await recordCollectRun({
      week_of: weekOf,
      status: runStatus,
      cities_total: targetCities.length,
      cities_collected: collectedCities.length,
      cities_existing: existing,
      results,
      errors,
      duration_ms: Date.now() - startedAt,
    });
    console.log(
      `collect ${weekOf}: ${runStatus} collected=${collectedCities.length} existing=${existing} total=${targetCities.length} ` +
        `results=${JSON.stringify(results)}`,
    );

    return NextResponse.json(
      {
      status: runStatus === "failed" ? "failed" : "collected",
      week_of: weekOf,
      data_mode: store.mode,
      ai_provider: aiProvider,
      cities_collected: collectedCities.length,
      cities_total: targetCities.length,
      newsletter_status: newsletterStatus,
      purchasing_power_status: ppStatus,
      skip_finalize: parsed.skipFinalize,
      ...(parsed.slug ? { slug: parsed.slug } : {}),
      results,
      ...(Object.keys(errors).length > 0 ? { errors } : {}),
      ...(Object.keys(fallbacks).length > 0 ? { llm_fallbacks: fallbacks } : {}),
      },
      { status: runStatus === "failed" ? 502 : 200 },
    );
  } catch (err) {
    console.error("Collection failed:", err);
    return NextResponse.json({ error: "Collection failed" }, { status: 500 });
  }
}

async function citiesFromWeekSnapshots(
  store: CollectStore,
  liveCities: Array<{ id: string; slug: string; name: string; state: string }>,
  weekOf: string,
): Promise<CollectedCity[]> {
  const snapshots = await store.listWeekSnapshots(weekOf);
  const bySlug = new Map(liveCities.map((city) => [city.slug, city]));
  const out: CollectedCity[] = [];
  for (const snap of snapshots) {
    const city = bySlug.get(snap.slug);
    if (!city) continue;
    out.push({
      id: city.id,
      slug: city.slug,
      name: city.name,
      state: city.state,
      bpi: snap.bpi,
      change: snap.change,
      cheapest: snap.cheapest,
      mostExpensive: snap.mostExpensive,
    });
  }
  return out;
}

async function runWeekFinalization(opts: {
  store: CollectStore;
  weekOf: string;
  cities: CollectedCity[];
  skipNewsIfPresent: boolean;
}): Promise<{ newsletterStatus: string; ppStatus: string }> {
  const { store, weekOf, cities, skipNewsIfPresent } = opts;
  if (!completeRelease(weekOf, cities)) {
    return { newsletterStatus: "held_incomplete", ppStatus: "held_incomplete" };
  }

  if (cities.length >= 2) {
    try {
      const report = await generateMarketReport({
        cities,
      });

      await store.upsertMarketReport({
        week_of: weekOf,
        headline: report.headline,
        summary: report.summary,
        factors: report.factors,
      });

      const newsAlready = skipNewsIfPresent
        ? await store.hasIndustryNews(weekOf)
        : false;
      if (!newsAlready) {
        const newsItems = await generateIndustryNews({
          cities: cities.map((c) => ({
            name: c.name,
            state: c.state,
            bpi: c.bpi,
          })),
          weekOf,
        });

        for (const item of newsItems) {
          await store.insertIndustryNews(item);
        }
      }
    } catch {
      // Report/news generation failure is non-fatal
    }
  }

  let ppStatus = "skipped";
  if (cities.length >= 1) {
    try {
      const { getMinimumWage } = await import("@/lib/wages");

      for (const cityData of cities) {
        const wage = getMinimumWage(cityData.slug, weekOf);
        const burgersPerHourValue = wage
          ? burgersPerHour(wage.min_wage, cityData.bpi)
          : null;
        if (!wage || burgersPerHourValue == null) continue;

        await store.upsertPurchasingPower({
          city_id: cityData.id,
          week_of: weekOf,
          min_wage: wage.min_wage,
          avg_bpi: cityData.bpi,
          burgers_per_hour: burgersPerHourValue,
          wage_source: wage.source,
        });
      }
      ppStatus = "computed";
    } catch {
      ppStatus = "failed";
    }
  }

  let newsletterStatus = "skipped";
  let nationalChangePct: number | null = null;
  try {
    const priorWeek = await store.latestPriorWeek(weekOf);
    if (priorWeek) {
      const [currentScores, priorScores] = await Promise.all([
        store.listWeekScores(weekOf),
        store.listWeekScores(priorWeek),
      ]);
      const bySlug = new Map<string, { week_of: string; bpi_score: number }[]>();
      for (const row of priorScores) {
        const history = bySlug.get(row.slug) ?? [];
        history.push({ week_of: priorWeek, bpi_score: row.bpi });
        bySlug.set(row.slug, history);
      }
      for (const row of currentScores) {
        const history = bySlug.get(row.slug) ?? [];
        history.push({ week_of: weekOf, bpi_score: row.bpi });
        bySlug.set(row.slug, history);
      }
      nationalChangePct = likeForLikeNationalChange(
        Array.from(bySlug.entries()).map(([slug, history]) => ({
          slug,
          history,
        })),
      );
    }
  } catch (err) {
    console.error("like-for-like national change skipped:", err);
  }

  if (cities.length >= 2) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        if (await store.hasNewsletter(weekOf)) {
          newsletterStatus = "exists";
          break;
        }

        const newsletter = await generateNewsletter({
          cities,
          weekOf,
          nationalChangePct,
        });

        await store.insertNewsletter({
          week_of: weekOf,
          headline: newsletter.headline,
          sections: newsletter,
        });

        newsletterStatus = "generated";
        revalidatePath("/newsletter");
        break;
      } catch {
        if (attempt === 0) {
          newsletterStatus = "retrying";
          await sleep(1000);
        } else {
          newsletterStatus = "failed";
        }
      }
    }
  }

  return { newsletterStatus, ppStatus };
}

async function finalizeWeek(opts: {
  store: CollectStore;
  liveCities: Array<{ id: string; slug: string; name: string; state: string }>;
  weekOf: string;
  aiProvider: string;
  startedAt: number;
}) {
  const { store, liveCities, weekOf, aiProvider, startedAt } = opts;
  const weekCities = await citiesFromWeekSnapshots(store, liveCities, weekOf);
  const finalized = await runWeekFinalization({
    store,
    weekOf,
    cities: weekCities,
    skipNewsIfPresent: true,
  });

  revalidatePath("/");
  revalidatePath("/cities");

  const results: Record<string, number> = {};
  for (const city of liveCities) {
    results[city.slug] = weekCities.some((row) => row.slug === city.slug) ? -1 : 0;
  }
  const existing = weekCities.length;
  const runStatus =
    existing === 0 ? "failed" : existing < liveCities.length ? "partial" : "ok";

  await recordCollectRun({
    week_of: weekOf,
    status: runStatus,
    cities_total: liveCities.length,
    cities_collected: 0,
    cities_existing: existing,
    results,
    errors: {},
    duration_ms: Date.now() - startedAt,
  });

  return NextResponse.json(
    {
      status: runStatus === "failed" ? "failed" : "finalized",
      finalize_only: true,
      week_of: weekOf,
      data_mode: store.mode,
      ai_provider: aiProvider,
      cities_collected: 0,
      cities_existing: existing,
      cities_total: liveCities.length,
      newsletter_status: finalized.newsletterStatus,
      purchasing_power_status: finalized.ppStatus,
      results,
    },
    { status: runStatus === "failed" ? 502 : 200 },
  );
}

function getMonday(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

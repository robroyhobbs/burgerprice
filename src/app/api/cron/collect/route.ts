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
import { createCollectStore } from "@/lib/collect-store";
import { isRateLimitError, resolveLlmProvider, takeLlmFallbackUsed } from "@/lib/llm";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { recordCollectRun } from "@/lib/collect-runs";
import { burgersPerHour } from "@/lib/purchasing-power-rank";
import {
  COLLECT_BUDGET_ERROR,
  COLLECT_CITY_SPACING_MS,
  COLLECT_RETRY_COOLDOWN_MS,
  COLLECT_TIME_BUDGET_MS,
  nextCollectAction,
  orderCollectCities,
  shouldRunRetryPass,
} from "@/lib/collect-budget";
import { likeForLikeNationalChange } from "@/lib/national";
import { liveCitiesForWeek } from "@/lib/city-roster";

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

  const startedAt = Date.now();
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

    const dry = request.nextUrl.searchParams.get("dry");
    if (dry === "1" || dry === "true") {
      const slug = request.nextUrl.searchParams.get("slug")?.trim() ?? "";
      if (!slug) {
        return NextResponse.json(
          { error: "dry=1 requires slug" },
          { status: 400 },
        );
      }
      const city = cities.find((row) => row.slug === slug);
      if (!city) {
        return NextResponse.json(
          { error: `No city with slug ${slug}` },
          { status: 404 },
        );
      }
      const prices = await researchBurgerPrices(city.name, city.state);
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

    const results: Record<string, number> = {};
    const errors: Record<string, string> = {};
    const fallbacks: Record<string, string> = {};
    const collectedCities: Array<{
      id: string;
      slug: string;
      name: string;
      state: string;
      bpi: number;
      change: number | null;
      cheapest: { restaurant: string; price: number };
      mostExpensive: { restaurant: string; price: number };
    }> = [];

    const presence = new Map<string, boolean>();
    for (const city of liveCities) {
      presence.set(city.id, await store.hasSnapshot(city.id, weekOf));
    }
    const ordered = orderCollectCities(
      liveCities,
      (city) => presence.get(city.id) === true,
    );
    let budgetStopped = false;

    const collectCity = async (city: (typeof ordered)[number]) => {
      takeLlmFallbackUsed();
      try {
        const prices = await researchBurgerPrices(city.name, city.state);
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
        // after the research call) must not mark a printed city as failed.
        try {
          const spotlight = await generateSpotlight(
            city.name,
            city.state,
            prices,
          );
          await store.insertSpotlight({
            city_id: city.id,
            week_of: weekOf,
            restaurant_name: spotlight.restaurantName,
            burger_name: spotlight.burgerName,
            price: spotlight.price,
            description: spotlight.description,
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.error(`collect ${weekOf} ${city.slug} spotlight skipped: ${msg.slice(0, 300)}`);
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
      shouldRunRetryPass(Date.now() - startedAt, rateLimited.length)
    ) {
      console.log(
        `collect ${weekOf}: retrying ${rateLimited.length} rate-limited cities after cooldown`,
      );
      await sleep(COLLECT_RETRY_COOLDOWN_MS);
      for (const [i, city] of rateLimited.entries()) {
        if (Date.now() - startedAt >= COLLECT_TIME_BUDGET_MS) break;
        if (i > 0) await sleep(COLLECT_CITY_SPACING_MS);
        await collectCity(city);
      }
    }

    if (collectedCities.length >= 2) {
      try {
        const report = await generateMarketReport({
          cities: collectedCities,
        });

        await store.upsertMarketReport({
          week_of: weekOf,
          headline: report.headline,
          summary: report.summary,
          factors: report.factors,
        });

        const newsItems = await generateIndustryNews({
          cities: collectedCities.map((c) => ({
            name: c.name,
            state: c.state,
            bpi: c.bpi,
          })),
          weekOf,
        });

        for (const item of newsItems) {
          await store.insertIndustryNews(item);
        }
      } catch {
        // Report/news generation failure is non-fatal
      }
    }

    let ppStatus = "skipped";
    if (collectedCities.length >= 1) {
      try {
        const { getMinimumWage } = await import("@/lib/wages");

        for (const cityData of collectedCities) {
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

    if (collectedCities.length >= 2) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          if (await store.hasNewsletter(weekOf)) {
            newsletterStatus = "exists";
            break;
          }

          const newsletter = await generateNewsletter({
            cities: collectedCities,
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

    revalidatePath("/");
    revalidatePath("/cities");

    const existing = Object.values(results).filter((v) => v === -1).length;
    // Nothing written and nothing already there means the week did NOT land.
    // Return 502 so Cloud Scheduler records a failure (and retries) instead of "Success".
    const landed = collectedCities.length + existing;
    const runStatus =
      landed === 0 ? "failed" : landed < liveCities.length ? "partial" : "ok";

    await recordCollectRun({
      week_of: weekOf,
      status: runStatus,
      cities_total: liveCities.length,
      cities_collected: collectedCities.length,
      cities_existing: existing,
      results,
      errors,
      duration_ms: Date.now() - startedAt,
    });
    console.log(
      `collect ${weekOf}: ${runStatus} collected=${collectedCities.length} existing=${existing} total=${liveCities.length} ` +
        `results=${JSON.stringify(results)}`,
    );

    return NextResponse.json(
      {
      status: runStatus === "failed" ? "failed" : "collected",
      week_of: weekOf,
      data_mode: store.mode,
      ai_provider: aiProvider,
      cities_collected: collectedCities.length,
      cities_total: liveCities.length,
      newsletter_status: newsletterStatus,
      purchasing_power_status: ppStatus,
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

function getMonday(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

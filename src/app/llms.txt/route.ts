import {
  getAllCities,
  getFoundingNationalBpiHistory,
  getNationalBpiHistory,
} from "@/lib/data";
import {
  likeForLikeNationalChange,
  nationalChartSeries,
} from "@/lib/national";
import { buildWeekSameStoreReads } from "@/lib/same-store";
import { CHAINS } from "@/lib/chain-items";
import { buildChainSummaries, formatChainLlmsLine } from "@/lib/chain-prices";
import { isNewCity, trackedPrintCount } from "@/lib/city-tenure";
import {
  formatBiggestMoversLine,
  formatCityLlmsLine,
  formatNationalBpiLine,
  formatNationalRangeLine,
  ranksPriciestFirst,
  recordDirectionsBySlug,
} from "@/lib/llms-txt";

export const dynamic = "force-dynamic";

const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || "https://burgerprice.com").replace(/\/$/, "");

/**
 * /llms.txt — a plain-text map of the site for AI assistants and answer
 * engines (llmstxt.org format): what the BPI is, how it's built, where the
 * pages and open data live, and the latest print per city, straight from the DB.
 *
 * History comes from the single getAllCities snapshot query (the same bulk
 * read /rankings and /data/bpi.json use). Rank, range, and records are
 * computed from that array. A record is omitted when that city's same-store
 * change for the week runs the other way. Movers use each city's stored
 * week-over-week change. The national range uses the long-run series: the
 * Founding 10 once board sizes differ, otherwise the same averages as the
 * homepage card. A missing print or a short tape drops that clause instead
 * of failing the document.
 */
export async function GET() {
  const cities = await getAllCities();
  const latestWeek = cities
    .map((c) => c.currentSnapshot?.week_of)
    .filter((w): w is string => Boolean(w))
    .sort()
    .at(-1);

  const nationalHistory = getNationalBpiHistory(cities);
  const series = cities.map((city) => ({
    slug: city.city.slug,
    history: city.history,
  }));
  const nationalLine = formatNationalBpiLine(
    nationalHistory,
    cities.map(({ city, currentSnapshot }) => ({
      name: city.name,
      state: city.state,
      slug: city.slug,
      bpi: currentSnapshot?.bpi_score ?? null,
      weekOf: currentSnapshot?.week_of ?? null,
    })),
    likeForLikeNationalChange(series),
  );
  const moversLine = formatBiggestMoversLine(
    cities.map(({ city, currentSnapshot }) => ({
      name: city.name,
      state: city.state,
      slug: city.slug,
      changePct: currentSnapshot?.change_pct ?? null,
      weekOf: currentSnapshot?.week_of ?? null,
    })),
  );
  const nationalRangeLine = formatNationalRangeLine(
    nationalChartSeries(
      nationalHistory,
      getFoundingNationalBpiHistory(cities),
      series,
    ),
  );
  const ranks = ranksPriciestFirst(cities);
  const records = latestWeek
    ? recordDirectionsBySlug(
        cities,
        latestWeek,
        buildWeekSameStoreReads(cities, latestWeek),
      )
    : new Map<string, "high" | "low">();

  const cityLines = cities
    .map(({ city, currentSnapshot, history }) =>
      formatCityLlmsLine({
        name: city.name,
        state: city.state,
        url: `${baseUrl}/cities/${city.slug}`,
        csvUrl: `${baseUrl}/data/bpi.csv?city=${city.slug}`,
        snapshot: currentSnapshot,
        history,
        rank: ranks.get(city.slug) ?? null,
        record: records.get(city.slug) ?? null,
        newCityPrints: isNewCity(trackedPrintCount(history))
          ? trackedPrintCount(history)
          : null,
      }),
    )
    .join("\n");

  const chainSummaries = buildChainSummaries(
    CHAINS,
    cities.map(({ city, history }) => ({ city, history })),
  );
  const chainLines =
    chainSummaries.length > 0
      ? [
          `- [Chain prices](${baseUrl}/prices): one menu item per chain, priced city by city`,
          ...chainSummaries.map((s) => formatChainLlmsLine(s, baseUrl)),
        ].join("\n")
      : "";

  const printLines = [
    `Latest print: ${latestWeek ? `week of ${latestWeek}` : "none yet"}. Weeks start on Monday; a new print lands each Monday.`,
  ];
  if (nationalLine) printLines.push(nationalLine);
  if (moversLine) printLines.push(moversLine);
  if (nationalRangeLine) printLines.push(nationalRangeLine);

  const body = `# Burger Price Index

> The Burger Price Index (BPI) tracks what a burger costs in ${cities.length} US cities, every week. Each city's BPI is a weighted average of estimated burger prices: fast food 20%, casual/diner 40%, premium/gourmet 40%, from roughly 10-15 restaurants per city. Model estimates are not verified menu offers. Check the data notes at /about#corrections. Data is free to reuse under CC BY 4.0 with attribution to burgerprice.com. The BPI is entertainment and information, not investment advice.

${printLines.join("\n")}

## Key pages

- [Home dashboard](${baseUrl}/): national BPI, this week's movers, and the price spread across cities
- [Monthly Burger CPI](${baseUrl}/monthly) uses the same ten cities across complete weeks.
- [Historical comparison](${baseUrl}/history) shows two markets over 4 to 52 weeks.
- [Press and research](${baseUrl}/press) offers data, citation guidance and charts.
- [Weekly burger inflation and affordability](${baseUrl}/burger-inflation) estimates changes, purchasing power and options at $10 or less.
- [Rankings](${baseUrl}/rankings): every city ranked by current-week BPI, priciest first
- [All cities](${baseUrl}/cities): the market list with links to each city page
- [About and methodology](${baseUrl}/about): how prices are sampled and weighted, the same-store check, and the FAQ
- [Weekly newsletter archive](${baseUrl}/newsletter): one issue per weekly print
- [RSS feed](${baseUrl}/feed.xml): new weekly issues
${chainLines}

## Open data

- [Full BPI history CSV](${baseUrl}/data/bpi.csv): one row per city per week, CC BY 4.0
- Per-city CSV: ${baseUrl}/data/bpi.csv?city=<slug>
- [Full BPI history JSON](${baseUrl}/data/bpi.json): same data grouped by city, CORS-open; add ?city=<slug> for one market

## Cities (latest print)

${cityLines}
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=900, s-maxage=3600",
    },
  });
}

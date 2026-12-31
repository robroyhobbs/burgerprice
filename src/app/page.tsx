import { MarketFront } from "@/components/market-front";
import { marketBoard } from "@/lib/market-board";
import Link from "next/link";
import { cache } from "react";
import {
  getDashboardData,
  getFoundingNationalBpiHistory,
  getNationalBpiHistory,
  getSpreadData,
  getPurchasingPower,
} from "@/lib/data";
import {
  likeForLikeNationalChange,
  nationalChartSeries,
} from "@/lib/national";
import { Header } from "@/components/header";
import { chartCities, headerCities } from "@/lib/header-cities";
import { NationalBpi } from "@/components/national-bpi";
import { BpiExplainer } from "@/components/bpi-explainer";
import { CityShowdown } from "@/components/city-showdown";
import { Leaderboard } from "@/components/leaderboard";
import { BiggestMovers } from "@/components/biggest-movers";
import { ChainPriceStrip } from "@/components/chain-price-strip";
import { CHAINS } from "@/lib/chain-items";
import { buildChainSummaries } from "@/lib/chain-prices";
import { CandlestickChart } from "@/components/candlestick-chart";
import { MarketReport } from "@/components/market-report";
import { IndustryNews } from "@/components/industry-news";
import { NewsletterForm } from "@/components/newsletter-form";
import { TheSpread } from "@/components/the-spread";
import { PurchasingPower } from "@/components/purchasing-power";
import { FindYourCity } from "@/components/find-your-city";
import { Footer } from "@/components/footer";
import { PrintDelayNotice } from "@/components/print-delay-notice";
import { getShowdownIndices, parseShowdownPair } from "@/lib/showdown";
import { buildBoardShakeupForWeek, buildRankMovements } from "@/lib/rank-ladder";
import {
  buildRecordWatchFaq,
  filterRecordPrintsBySameStore,
  findRecordPrintsForWeek,
} from "@/lib/city-readout";
import { buildWeekSameStoreReads } from "@/lib/same-store";
import { newsletterRankShareClause, showdownOgPath } from "@/lib/share";
import {
  buildFaqPageJsonLd,
  buildHomePageJsonLd,
  buildShowdownFaqItems,
} from "@/lib/json-ld";
import {
  buildHomeAveragePriceFaq,
  buildHomeMetaDescription,
  buildHomeMetaTitle,
  homeMetaInputFromNational,
} from "@/lib/home-meta";
import type { DashboardData } from "@/lib/types";
import type { Metadata } from "next";

const loadHomeDashboard = cache(getDashboardData);

/** Same national print the card and /llms.txt already use. */
function nationalHomeMeta(data: DashboardData) {
  return homeMetaInputFromNational({
    history: getNationalBpiHistory(data.cities),
    changePct: likeForLikeNationalChange(
      data.cities.map((city) => ({
        slug: city.city.slug,
        history: city.history,
      })),
    ),
    cities: data.cities.map((city) => ({
      name: city.city.name,
      slug: city.city.slug,
      bpi: city.currentSnapshot?.bpi_score ?? null,
      weekOf: city.currentSnapshot?.week_of ?? null,
    })),
  });
}

export const dynamic = "force-dynamic";
export const revalidate = 3600;

interface HomeProps {
  searchParams: Promise<{
    showdown?: string | string[];
    left?: string | string[];
    right?: string | string[];
  }>;
}

function firstParam(v: string | string[] | undefined): string | null {
  if (typeof v === "string") return v;
  if (Array.isArray(v) && typeof v[0] === "string") return v[0];
  return null;
}

export async function generateMetadata({
  searchParams,
}: HomeProps): Promise<Metadata> {
  const sp = await searchParams;
  const raw = firstParam(sp.showdown);
  // Always declare apex homepage as canonical (fixes GSC duplicate www/apex).
  const canonical = "/";
  if (raw == null || raw === "") {
    // Explicit images required: a bare openGraph override drops layout images,
    // which left the live homepage without og:image (hurts FB/iMessage/LinkedIn shares).
    const data = await loadHomeDashboard();
    const homeMeta = nationalHomeMeta(data);
    const {stats,rows} = marketBoard(data.cities);
    const ogImage = "/api/og?week="+homeMeta.weekOf+"&cities="+rows.length+"&index="+homeMeta.avgBpi;
    const title = stats?.affordable && rows.length > 1
      ? "Average Burger Price in the US | $"+stats.mean.toFixed(2)+" Across "+rows.length+" Cities"
      : buildHomeMetaTitle(homeMeta);
    const description = stats
      ? "The estimated average burger price is $"+stats.mean.toFixed(2)+" across "+stats.count+" listings. See what $10 buys by city and compare individual burgers with the weighted index."
      : buildHomeMetaDescription(homeMeta);
    return {
      title: { absolute: title },
      description,
      alternates: { canonical },
      openGraph: {
        title,
        description,
        url: canonical,
        images: [
          {
            url: ogImage,
            width: 1200,
            height: 630,
            alt: "Burger Price Index — national BPI share card",
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [ogImage],
      },
    };
  }

  const pair = parseShowdownPair(raw, null, null);
  const ogImage = pair
    ? showdownOgPath(pair[0], pair[1])
    : showdownOgPath();

  const title = "Weekly City Showdown | Burger Price Index";
  const description =
    "This week's head-to-head BPI matchup. Bloomberg Terminal energy, Wendy's drive-thru prices.";

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: "Weekly BPI City Showdown",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

export default async function Home({ searchParams }: HomeProps) {
  // ?showdown=slug,slug (or ?left=&right=) renders that pair; otherwise weekly rotation.
  const sp = await searchParams;
  const requestedPair = parseShowdownPair(
    firstParam(sp.showdown),
    firstParam(sp.left),
    firstParam(sp.right),
  );

  const [data, purchasingPower] = await Promise.all([
    loadHomeDashboard(),
    getPurchasingPower(),
  ]);
  const nationalHistory = getNationalBpiHistory(data.cities);
  const nationalSeries = data.cities.map((city) => ({
    slug: city.city.slug,
    history: city.history,
  }));
  const foundingHistory = getFoundingNationalBpiHistory(data.cities);
  const chartHistory = nationalChartSeries(
    nationalHistory,
    foundingHistory,
    nationalSeries,
  );
  const spread = getSpreadData(data.cities);

  // Cheapest / priciest cities by current BPI (for national share caption)
  const rankedByBpi = data.cities
    .map((c) => ({
      name: c.city.name,
      bpi: c.currentSnapshot?.bpi_score ?? null,
    }))
    .filter((c): c is { name: string; bpi: number } => c.bpi != null)
    .sort((a, b) => a.bpi - b.bpi);
  const cheapestCity = rankedByBpi[0]?.name ?? null;
  const mostExpensiveCity =
    rankedByBpi.length > 0 ? rankedByBpi[rankedByBpi.length - 1].name : null;

  const nationalCurrent =
    nationalHistory.length > 0
      ? nationalHistory[nationalHistory.length - 1]
      : null;
  const nationalChangePct = likeForLikeNationalChange(nationalSeries);
  const nationalRankLine = nationalCurrent
    ? newsletterRankShareClause(
        buildBoardShakeupForWeek(
          data.cities,
          String(nationalCurrent.week_of).slice(0, 10),
        ),
      )
    : null;
  const recordWeek = String(
    nationalCurrent?.week_of ?? data.weekOf ?? "",
  ).slice(0, 10);
  const records = recordWeek
    ? filterRecordPrintsBySameStore(
        findRecordPrintsForWeek(data.cities, recordWeek),
        buildWeekSameStoreReads(data.cities, recordWeek),
      )
    : { highs: [], lows: [] };

  // Pick 2 showdown cities: shared pair from the URL when both are valid,
  // otherwise the deterministic weekly rotation.
  const [idx1, idx2] = getShowdownIndices(data.weekOf, data.cities.length);
  const weeklyShowdown = [data.cities[idx1], data.cities[idx2]].filter(Boolean);
  const findPrinted = (slug: string) =>
    data.cities.find(
      (c) => c.city.slug === slug && c.currentSnapshot?.bpi_score != null,
    );
  const requestedLeft = requestedPair ? findPrinted(requestedPair[0]) : undefined;
  const requestedRight = requestedPair ? findPrinted(requestedPair[1]) : undefined;
  const isCustomShowdown = Boolean(
    requestedLeft && requestedRight && requestedLeft !== requestedRight,
  );
  const showdownCities =
    isCustomShowdown && requestedLeft && requestedRight
      ? [requestedLeft, requestedRight]
      : weeklyShowdown;
  const pickerCities = data.cities
    .filter((c) => c.currentSnapshot?.bpi_score != null)
    .map((c) => ({ slug: c.city.slug, name: c.city.name, state: c.city.state }))
    .sort((a, b) => a.name.localeCompare(b.name));
  // Same prior-print rules as the city pages and the leaderboard arrows.
  const rankMoves = buildRankMovements(data.cities);
  const leftMove = showdownCities[0]
    ? rankMoves.get(showdownCities[0].city.slug)
    : undefined;
  const rightMove = showdownCities[1]
    ? rankMoves.get(showdownCities[1].city.slug)
    : undefined;

  // For the trend chart, show the showdown pair
  const trendCities =
    showdownCities.length >= 2 ? showdownCities : data.cities.slice(0, 2);

  const showdownFaqItems =
    showdownCities.length >= 2
      ? buildShowdownFaqItems({
          weekOf: data.weekOf ?? nationalCurrent?.week_of ?? null,
          leftName: showdownCities[0].city.name,
          leftState: showdownCities[0].city.state,
          leftSlug: showdownCities[0].city.slug,
          leftBpi: showdownCities[0].currentSnapshot?.bpi_score ?? null,
          rightName: showdownCities[1].city.name,
          rightState: showdownCities[1].city.state,
          rightSlug: showdownCities[1].city.slug,
          rightBpi: showdownCities[1].currentSnapshot?.bpi_score ?? null,
          nationalAvg: nationalCurrent?.avg_bpi ?? null,
          cityCount: nationalCurrent?.city_count ?? data.cities.length,
          cheapestCity,
          mostExpensiveCity,
        })
      : [];
  const recordFaq =
    showdownFaqItems.length > 0 ? buildRecordWatchFaq(records) : null;
  const board = marketBoard(data.cities);
  const averagePriceFaq = buildHomeAveragePriceFaq(nationalHomeMeta(data));
  if (averagePriceFaq && board.stats && nationalCurrent) {
    averagePriceFaq.a = "The "+board.stats.count+" menu listings averaged $"+board.stats.mean.toFixed(2)+" for the week of "+data.weekOf+". The tier-weighted index was $"+nationalCurrent.avg_bpi.toFixed(2)+" across "+board.rows.length+" cities.";
  }
  const homeFaqItems = [
    ...(averagePriceFaq ? [averagePriceFaq] : []),
    ...showdownFaqItems,
    ...(recordFaq ? [recordFaq] : []),
  ];
  const showdownFaqJsonLd =
    homeFaqItems.length > 0 ? buildFaqPageJsonLd(homeFaqItems) : null;

  const homePageJsonLd = buildHomePageJsonLd({
    weekOf: data.weekOf ?? nationalCurrent?.week_of ?? null,
    nationalAvg: nationalCurrent?.avg_bpi ?? null,
    cityCount: nationalCurrent?.city_count ?? data.cities.length,
  });

  return (
    <div className="min-h-screen bg-paper dark:bg-grill">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(homePageJsonLd),
        }}
      />
      {showdownFaqJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(showdownFaqJsonLd),
          }}
        />
      ) : null}
      <Header cities={headerCities(data.cities)} />
      <main id="main-content" tabIndex={-1} className="home-paper">
        <PrintDelayNotice weekOf={data.weekOf} />
        <nav className="section-nav" aria-label="Explore the report"><a href="#markets">Markets</a><a href="#city-showdown">Compare cities</a><a href="#charts">Charts &amp; rankings</a><a href="#value">Purchasing power</a><a href="#showdown-faq">FAQ</a></nav>
        {nationalCurrent && <MarketFront board={board} index={nationalCurrent.avg_bpi} expected={data.cities.length} />}
        <details className="max-w-7xl mx-auto px-6"><summary className="cursor-pointer py-3 font-bold">Index history, weekly change and records</summary>
        <NationalBpi
          history={nationalHistory}
          changePct={nationalChangePct}
          chartHistory={chartHistory}
          cheapestCity={cheapestCity}
          mostExpensiveCity={mostExpensiveCity}
          rankLine={nationalRankLine}
          recordHighs={records.highs}
          recordLows={records.lows}
        />

        <BpiExplainer
          avgBpi={nationalCurrent?.avg_bpi ?? null}
          changePct={nationalChangePct}
          cityCount={nationalCurrent?.city_count ?? data.cities.length}
          cheapestCity={cheapestCity}
          mostExpensiveCity={mostExpensiveCity}
        />
        </details>
        <CityShowdown
          cities={showdownCities}
          weekOf={data.weekOf}
          pickerCities={pickerCities}
          isCustom={isCustomShowdown}
          leftRank={leftMove?.rank ?? null}
          leftPrevRank={leftMove?.prevRank ?? null}
          rightRank={rightMove?.rank ?? null}
          rightPrevRank={rightMove?.prevRank ?? null}
        />

        <div className="feature-pair">
        <BiggestMovers cities={data.cities} showFullPageLink />
        <ChainPriceStrip
          summaries={buildChainSummaries(
            CHAINS,
            data.cities.map((c) => ({ city: c.city, history: c.history })),
          )}
        />
        </div>
        <div id="charts" className="chart-desk">
        <Leaderboard
          cities={data.cities}
          nationalBpi={
            nationalCurrent &&
            (!data.weekOf || nationalCurrent.week_of === data.weekOf)
              ? nationalCurrent.avg_bpi
              : null
          }
        />
        <CandlestickChart cities={chartCities(trendCities)} />
        </div>
        <div className="dispatches">
        <MarketReport report={data.latestReport} cities={data.cities} />
        <IndustryNews news={data.news} />
        </div>
        <NewsletterForm source="home" />
        <div className="value-desk" id="value">
        <TheSpread
          cheapest={spread.cheapest}
          mostExpensive={spread.mostExpensive}
        />
        <PurchasingPower data={purchasingPower} />
        </div>
        <FindYourCity cities={data.cities.map((c) => c.city)} />
        {/* Showdown FAQ — mirrors FAQPage JSON-LD */}
        {homeFaqItems.length > 0 ? (
          <section
            className="max-w-7xl mx-auto px-6 pb-4"
            aria-labelledby="showdown-faq"
          >
            <h2
              id="showdown-faq"
              className="font-headline text-2xl text-ketchup dark:text-mustard mb-6"
            >
              Questions about the index
            </h2>
            <div className="space-y-4">
              {homeFaqItems.map((item) => (
                <details
                  key={item.q}
                  className="group bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter px-5 py-4"
                >
                  <summary className="cursor-pointer list-none font-medium text-sm text-gray-900 dark:text-white flex items-center justify-between gap-4">
                    {item.q}
                    <span className="text-gray-300 dark:text-gray-600 group-open:rotate-45 transition-transform text-lg leading-none">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
            <p className="text-xs text-gray-400 mt-6">
              Dig into{" "}
              {showdownCities.length >= 2 ? (
                <>
                  <Link
                    href={`/cities/${showdownCities[0].city.slug}`}
                    className="text-ketchup dark:text-mustard hover:underline"
                  >
                    {showdownCities[0].city.name}
                  </Link>
                  {" or "}
                  <Link
                    href={`/cities/${showdownCities[1].city.slug}`}
                    className="text-ketchup dark:text-mustard hover:underline"
                  >
                    {showdownCities[1].city.name}
                  </Link>
                </>
              ) : (
                "either matchup city"
              )}
              , browse{" "}
              <Link
                href="/cities"
                className="text-ketchup dark:text-mustard hover:underline"
              >
                All Cities
              </Link>
              , or see methodology on{" "}
              <Link
                href="/about"
                className="text-ketchup dark:text-mustard hover:underline"
              >
                About
              </Link>
              .
            </p>
          </section>
        ) : null}

      </main>
      <Footer />
    </div>
  );
}

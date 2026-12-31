import Link from "next/link";
import { Fragment } from "react";
import type { Metadata } from "next";
import { getAllCities, getNationalBpiHistory } from "@/lib/data";
import { buildRankingsMeta } from "@/lib/rankings-meta";
import { likeForLikeNationalChange } from "@/lib/national";
import {
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  getSiteBaseUrl,
} from "@/lib/json-ld";
import { Header } from "@/components/header";
import { headerCities } from "@/lib/header-cities";
import { PrintDelayNotice } from "@/components/print-delay-notice";
import { Footer } from "@/components/footer";
import { Leaderboard } from "@/components/leaderboard";
import { BiggestMovers } from "@/components/biggest-movers";
import { SameStoreBoard } from "@/components/same-store-board";
import { ShareStrip } from "@/components/share-strip";
import { Breadcrumbs } from "@/components/breadcrumbs";
import {
  buildRankingsCaption,
  newsletterRankShareClause,
  rankingsOgPath,
  rankingsShareUrl,
} from "@/lib/share";
import type { CityDashboardData } from "@/lib/types";
import {
  filterRecordPrintsBySameStore,
  findRecordPrints,
  recordPrintTokens,
  type CityRecordPrint,
} from "@/lib/city-readout";
import { buildWeekSameStoreReads } from "@/lib/same-store";
import { buildTierLeaderboards, type TierLeaderboard } from "@/lib/restaurant-utils";
import {
  buildBoardShakeup,
  buildBottomStreak,
  buildLongestStreak,
  type BoardShakeupData,
  type RankStreak,
} from "@/lib/rank-ladder";
import {
  buildPurchasingPowerBoard,
  buildPurchasingPowerBoardFaq,
  type PowerCity,
} from "@/lib/purchasing-power-rank";
import { PurchasingPowerBoard } from "@/components/purchasing-power-board";
import { MomentumBoard } from "@/components/momentum-board";
import {
  buildMomentumBoard,
  buildMomentumBoardFaq,
} from "@/lib/momentum-board";
import { SinceTrackingBoard } from "@/components/since-tracking-board";
import {
  buildSinceTrackingBoard,
  buildSinceTrackingBoardFaq,
  buildSinceTrackingJoined,
} from "@/lib/since-tracking-board";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

const TITLE = "Weekly City Rankings | Burger Price Index";
const DESCRIPTION =
  "Weekly BPI leaderboard across US cities — national print, biggest movers, and high/low callouts. Bloomberg rigor. Wendy's frostiness.";
const canonical = `${getSiteBaseUrl()}/rankings`;

export async function generateMetadata(): Promise<Metadata> {
  let meta: { title: string; description: string } | null = null;
  try {
    const cities = await getAllCities();
    meta = buildRankingsMeta(
      cities.map((c) => ({
        name: c.city.name,
        bpi: c.currentSnapshot?.bpi_score ?? null,
        weekOf: c.currentSnapshot?.week_of ?? null,
      })),
    );
  } catch {
    // DB hiccup: keep the static copy.
  }
  const title = meta?.title ?? TITLE;
  const description = meta?.description ?? DESCRIPTION;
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
          url: rankingsOgPath(),
          width: 1200,
          height: 630,
          alt: "Burger Price Index — weekly city rankings share card",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [rankingsOgPath()],
    },
  };
}

const FAQ_ITEMS = [
  {
    q: "How are cities ranked?",
    a: "By current-week BPI score, highest to lowest. BPI is a weighted average of fast-food, casual, and gourmet burger prices in each city — same methodology every week.",
  },
  {
    q: "What does WoW mean?",
    a: "Week-over-week change in BPI. Green (down) means burgers got cheaper; red (up) means they got pricier. Flat weeks show a dash.",
  },
  {
    q: "Is a big weekly move a real price change?",
    a: "Not always. The weekly basket can swap restaurants in and out, so the Same-Store Board compares each city's headline WoW with the average move at restaurants priced both weeks. A gap of 5 points or more means the swing is mostly basket mix, not menu boards.",
  },
  {
    q: "How often does the leaderboard update?",
    a: "Every week. We reprint the national average and reshuffle the city table after the latest collection run clears.",
  },
  {
    q: "Which city has the cheapest burgers by type?",
    a: "The Cheapest by Tier section ranks every city on its average fast-food, casual, and premium burger price this week, so you can see where a drive-thru burger or a sit-down burger costs least, separate from the overall BPI.",
  },
  {
    q: "Where can I dig into a single city?",
    a: "Click any row for that city's full profile — restaurant prices, trends, and how it stacks up against the national print.",
  },
];

type RankedCity = CityDashboardData & {
  bpi: number | null;
};

function rankCities(cities: CityDashboardData[]): RankedCity[] {
  return [...cities]
    .map((c) => ({
      ...c,
      bpi: c.currentSnapshot?.bpi_score ?? null,
    }))
    .sort((a, b) => {
      if (a.bpi === null && b.bpi === null) return 0;
      if (a.bpi === null) return 1;
      if (b.bpi === null) return -1;
      return b.bpi - a.bpi;
    });
}

type FaqItem = {
  q: string;
  a: string;
  /** Set when the visible answer should link a phrase. JSON-LD keeps `a` plain. */
  href?: string;
  linkLabel?: string;
};

function rankingsFaqItems(extras: readonly (FaqItem | null)[]): FaqItem[] {
  const items = [...FAQ_ITEMS];
  const dig = items.findIndex((item) => item.q.startsWith("Where can I dig"));
  const insertAt = dig === -1 ? items.length : dig;
  const extra = extras.filter((item): item is FaqItem => item != null);
  items.splice(insertAt, 0, ...extra);
  return items;
}

function FaqAnswer({ item }: { item: FaqItem }) {
  const { a, href, linkLabel } = item;
  if (!href || !linkLabel) return a;
  const at = a.indexOf(linkLabel);
  if (at < 0) return a;
  return (
    <>
      {a.slice(0, at)}
      <Link
        href={href}
        className="text-ketchup dark:text-mustard hover:underline"
      >
        {linkLabel}
      </Link>
      {a.slice(at + linkLabel.length)}
    </>
  );
}

function buildJsonLd(
  ranked: RankedCity[],
  weekOf: string | null,
  faqItems: readonly FaqItem[],
): Record<string, unknown>[] {
  const base = getSiteBaseUrl();
  const pageUrl = `${base}/rankings`;

  const itemList = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Weekly BPI City Rankings",
    description: DESCRIPTION,
    url: pageUrl,
    numberOfItems: ranked.filter((c) => c.bpi != null).length,
    itemListOrder: "https://schema.org/ItemListOrderDescending",
    itemListElement: ranked
      .filter((c) => c.bpi != null)
      .map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: `${c.city.name}, ${c.city.state}`,
        url: `${base}/cities/${c.city.slug}`,
      })),
  };

  const faqPage = buildFaqPageJsonLd(faqItems);

  const webpage: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: TITLE,
    description: DESCRIPTION,
    url: pageUrl,
    isPartOf: {
      "@type": "WebSite",
      name: "Burger Price Index",
      url: base,
    },
  };
  if (weekOf) webpage.dateModified = weekOf;

  const breadcrumb = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Rankings", path: "/rankings" },
  ]);

  return [webpage, itemList, faqPage, breadcrumb];
}

export default async function RankingsPage() {
  const cities = await getAllCities();
  const ranked = rankCities(cities);
  const nationalHistory = getNationalBpiHistory(cities);
  const nationalCurrent =
    nationalHistory.length > 0
      ? nationalHistory[nationalHistory.length - 1]
      : null;
  const nationalChange = likeForLikeNationalChange(
    cities.map((city) => ({ slug: city.city.slug, history: city.history })),
  );

  const weekOf =
    nationalCurrent?.week_of ??
    cities.find((c) => c.currentSnapshot)?.currentSnapshot?.week_of ??
    null;

  const withBpi = ranked.filter(
    (c): c is RankedCity & { bpi: number } => c.bpi !== null,
  );
  const highest = withBpi[0] ?? null;
  const lowest = withBpi.length > 0 ? withBpi[withBpi.length - 1] : null;

  const weekLabel = weekOf
    ? new Date(weekOf + "T00:00:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const tierBoards = buildTierLeaderboards(
    cities
      .filter((c) => c.currentSnapshot)
      .map((c) => ({
        city: c.city,
        prices: c.currentSnapshot?.raw_prices ?? [],
      })),
  );

  const shakeup = buildBoardShakeup(cities);
  const longestReign = shakeup ? buildLongestStreak(cities) : null;
  const bottomReign = shakeup ? buildBottomStreak(cities) : null;
  const printed = findRecordPrints(cities);
  const recordWeek = (printed.highs[0] ?? printed.lows[0])?.weekOf;
  const records = recordWeek
    ? filterRecordPrintsBySameStore(
        printed,
        buildWeekSameStoreReads(cities, recordWeek),
      )
    : printed;

  const powerCities: PowerCity[] = cities.map((c) => ({
    slug: c.city.slug,
    name: c.city.name,
    state: c.city.state,
    bpi: c.currentSnapshot?.bpi_score ?? null,
    weekOf: c.currentSnapshot?.week_of ?? null,
  }));
  const powerBoard = buildPurchasingPowerBoard(powerCities, { weekOf });
  const tapeCities = cities.map((c) => ({
    slug: c.city.slug,
    name: c.city.name,
    state: c.city.state,
    history: c.history,
  }));
  const momentumBoard = buildMomentumBoard(tapeCities);
  const sinceTrackingBoard = buildSinceTrackingBoard(tapeCities);
  const sinceTrackingJoined = buildSinceTrackingJoined(tapeCities);
  const faqItems = rankingsFaqItems([
    buildPurchasingPowerBoardFaq(powerBoard),
    buildMomentumBoardFaq(momentumBoard),
    buildSinceTrackingBoardFaq(sinceTrackingBoard),
  ]);

  const jsonLd = buildJsonLd(ranked, weekOf, faqItems);
  const natUp = nationalChange !== null && nationalChange > 0;
  const natDown = nationalChange !== null && nationalChange < 0;

  return (
    <div className="min-h-screen bg-paper dark:bg-grill">
      {jsonLd.map((block, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(block) }}
        />
      ))}
      <Header cities={headerCities(cities)} />
      <main id="main-content" tabIndex={-1} className="ranks-paper">
        <PrintDelayNotice weekOf={weekOf} />
        {/* Hero + national print */}
        <section className="max-w-7xl mx-auto px-6 pt-10 pb-4">
          <Breadcrumbs
            className="mb-4"
            crumbs={[
              { name: "Home", path: "/" },
              { name: "Rankings", path: "/rankings" },
            ]}
          />
          <p className="text-xs uppercase tracking-widest text-gray-400 font-medium mb-3">
            Weekly print
            {weekLabel ? ` · Week of ${weekLabel}` : ""}
          </p>
          <h1 className="font-headline text-3xl md:text-5xl text-ketchup dark:text-mustard mb-3">
            City Rankings
          </h1>
          <p className="text-gray-500 dark:text-gray-400 max-w-2xl mb-8">
            The full BPI leaderboard — who&apos;s richest on the bun, who
            cooled off, and where the national average sits this week.
          </p>

          <div className="metrics grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter p-5">
              <p className="text-[10px] uppercase tracking-widest text-gray-400 font-medium mb-2">
                National BPI
              </p>
              <p className="bpi-number text-3xl font-bold text-gray-900 dark:text-white">
                {nationalCurrent
                  ? `$${nationalCurrent.avg_bpi.toFixed(2)}`
                  : "—"}
              </p>
              {nationalChange !== null && (
                <p
                  className={`bpi-number text-sm font-bold mt-1 ${
                    natUp
                      ? "text-negative dark:text-red-400"
                      : natDown
                        ? "text-lettuce dark:text-lettuce-light"
                        : "text-gray-400"
                  }`}
                >
                  {natUp ? "▲" : natDown ? "▼" : "—"}{" "}
                  {Math.abs(nationalChange).toFixed(1)}% WoW
                </p>
              )}
              <p className="text-xs text-gray-400 mt-2">
                Avg across {nationalCurrent?.city_count ?? cities.length} cities
              </p>
            </div>

            <div className="bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter p-5">
              <p className="text-[10px] uppercase tracking-widest text-gray-400 font-medium mb-2">
                Highest BPI
              </p>
              {highest ? (
                <>
                  <Link
                    href={`/cities/${highest.city.slug}`}
                    className="font-headline text-xl text-gray-900 dark:text-white hover:text-ketchup dark:hover:text-mustard transition-colors"
                  >
                    {highest.city.name}
                    <span className="text-gray-400 font-body text-sm ml-1">
                      {highest.city.state}
                    </span>
                  </Link>
                  <p className="bpi-number text-2xl font-bold text-gray-900 dark:text-white mt-1">
                    ${highest.bpi.toFixed(2)}
                  </p>
                </>
              ) : (
                <p className="text-gray-400">—</p>
              )}
            </div>

            <div className="bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter p-5">
              <p className="text-[10px] uppercase tracking-widest text-gray-400 font-medium mb-2">
                Lowest BPI
              </p>
              {lowest ? (
                <>
                  <Link
                    href={`/cities/${lowest.city.slug}`}
                    className="font-headline text-xl text-gray-900 dark:text-white hover:text-ketchup dark:hover:text-mustard transition-colors"
                  >
                    {lowest.city.name}
                    <span className="text-gray-400 font-body text-sm ml-1">
                      {lowest.city.state}
                    </span>
                  </Link>
                  <p className="bpi-number text-2xl font-bold text-gray-900 dark:text-white mt-1">
                    ${lowest.bpi.toFixed(2)}
                  </p>
                </>
              ) : (
                <p className="text-gray-400">—</p>
              )}
            </div>
          </div>

          {shakeup && (
            <BoardShakeup
              shakeup={shakeup}
              longest={longestReign}
              bottom={bottomReign}
              records={records}
            />
          )}
        </section>

        {nationalCurrent && weekOf && (
          <section className="max-w-7xl mx-auto px-6 pb-2">
            <ShareStrip
              shareUrl={rankingsShareUrl()}
              caption={buildRankingsCaption({
                weekOf,
                avgBpi: nationalCurrent.avg_bpi,
                changePct: nationalChange,
                cityCount: nationalCurrent.city_count,
                topCity: highest ? highest.city.name : null,
                topBpi: highest?.bpi ?? null,
                valueCity: lowest ? lowest.city.name : null,
                valueBpi: lowest?.bpi ?? null,
                rankLine: newsletterRankShareClause(shakeup),
              })}
              label="Share the leaderboard"
            />
          </section>
        )}

        <nav className="section-nav" aria-label="Rankings sections">
          <a href="#leaderboard">City standings</a>
          {tierBoards.length>0 && <a href="#tier-rankings-heading">By tier</a>}
          {powerBoard?.length && <a href="#purchasing-power">Wages</a>}
          {momentumBoard?.length && <a href="#momentum">Momentum</a>}
          <a href="#ranking-faq">FAQ</a>
        </nav>

        <Leaderboard
          cities={cities}
          showFullPageLink={false}
          nationalBpi={
            nationalCurrent &&
            (!weekOf || nationalCurrent.week_of === weekOf)
              ? nationalCurrent.avg_bpi
              : null
          }
        />

        <div className="max-w-7xl mx-auto px-6 pb-4 -mt-4">
          <p className="text-xs text-gray-400">
            Looking for a city?{" "}
            <Link
              href="/cities"
              className="text-ketchup dark:text-mustard hover:underline"
            >
              Browse all cities
            </Link>
            .
          </p>
        </div>

        <BiggestMovers cities={cities} />

        <SameStoreBoard cities={cities} />

        {tierBoards.length > 0 && (
          <section
            className="max-w-7xl mx-auto px-6 py-8"
            aria-labelledby="tier-rankings-heading"
          >
            <div className="flex items-center gap-3 mb-6">

              <div>
                <h2
                  id="tier-rankings-heading"
                  className="font-headline text-2xl text-ketchup dark:text-mustard leading-none"
                >
                  Cheapest by Tier
                </h2>
                <p className="text-xs text-gray-400 mt-1">
                  Average burger price by type, cheapest city first
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {tierBoards.map((board) => (
                <TierColumn key={board.tier} board={board} />
              ))}
            </div>
          </section>
        )}

        <PurchasingPowerBoard rows={powerBoard} />

        <MomentumBoard rows={momentumBoard} />

        <SinceTrackingBoard
          rows={sinceTrackingBoard}
          joined={sinceTrackingJoined}
        />

        {/* FAQ */}
        <section id="ranking-faq" className="max-w-7xl mx-auto px-6 py-10">
          <h2 className="font-headline text-2xl text-ketchup dark:text-mustard mb-6">
            Rankings FAQ
          </h2>
          <div className="space-y-4">
            {faqItems.map((item) => (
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
                  <FaqAnswer item={item} />
                </p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}

function TierColumn({ board }: { board: TierLeaderboard }) {
  const top = board.cities.slice(0, 3);
  const priciest =
    board.cities.length > 3 ? board.cities[board.cities.length - 1] : null;
  return (
    <div className="bg-white dark:bg-grill-light rounded-3xl border border-gray-200 dark:border-grill-lighter overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-100 dark:border-grill-lighter flex items-baseline justify-between gap-3">
        <h3 className="font-headline text-lg text-gray-900 dark:text-white">
          {board.label}
        </h3>
        <p className="bpi-number text-xs text-gray-400">
          ${board.nationalAvg.toFixed(2)} avg across {board.cities.length}{" "}
          {board.cities.length === 1 ? "city" : "cities"}
        </p>
      </div>
      <ol>
        {top.map((c, i) => (
          <li key={c.slug}>
            <TierRow rank={i + 1} item={c} />
          </li>
        ))}
      </ol>
      {priciest && (
        <div className="border-t border-gray-100 dark:border-grill-lighter">
          <p className="px-6 pt-3 text-[10px] uppercase tracking-widest text-gray-400 font-medium">
            Priciest
          </p>
          <TierRow rank={board.cities.length} item={priciest} />
        </div>
      )}
    </div>
  );
}

function TierRow({
  rank,
  item,
}: {
  rank: number;
  item: TierLeaderboard["cities"][number];
}) {
  return (
    <Link
      href={`/cities/${item.slug}`}
      className="flex items-center justify-between gap-3 px-6 py-3 hover:bg-gray-50 dark:hover:bg-grill transition-colors"
    >
      <div className="flex items-baseline gap-3">
        <span className="bpi-number text-xs text-gray-400 w-5">{rank}</span>
        <p className="font-medium text-sm text-gray-900 dark:text-white">
          {item.name}
          <span className="text-gray-400 ml-1">{item.state}</span>
        </p>
      </div>
      <div className="text-right">
        <p className="bpi-number text-sm font-bold text-gray-900 dark:text-white">
          ${item.avg.toFixed(2)}
        </p>
        <p className="text-[10px] text-gray-400">
          {item.count} {item.count === 1 ? "spot" : "spots"}
        </p>
      </div>
    </Link>
  );
}

function BoardShakeup({
  shakeup,
  longest,
  bottom,
  records,
}: {
  shakeup: BoardShakeupData;
  longest: RankStreak | null;
  bottom: RankStreak | null;
  records: { highs: CityRecordPrint[]; lows: CityRecordPrint[] };
}) {
  const since = new Date(shakeup.prevWeekOf + "T00:00:00").toLocaleDateString(
    "en-US",
    { month: "short", day: "numeric" },
  );
  const { climber, slider, held, total } = shakeup;
  const spots = (n: number) => `${n} ${n === 1 ? "spot" : "spots"}`;
  const showBottom = Boolean(
    longest && bottom && bottom.slug !== longest.slug,
  );
  return (
    <div
      className="mt-4 bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter px-5 py-4"
      aria-label="Board shakeup"
    >
      <p className="text-[10px] uppercase tracking-widest text-gray-400 font-medium mb-2">
        Board shakeup · since week of {since}
      </p>
      {climber || slider ? (
        <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
          {climber && (
            <>
              <span className="text-negative dark:text-red-400 font-bold">▲</span>{" "}
              Biggest climber:{" "}
              <Link
                href={`/cities/${climber.slug}`}
                className="font-medium text-gray-900 dark:text-white hover:text-ketchup dark:hover:text-mustard"
              >
                {climber.name}
              </Link>
              , up {spots(climber.spots)} to #{climber.rank} (from #{climber.prevRank}).{" "}
            </>
          )}
          {slider && (
            <>
              <span className="text-lettuce dark:text-lettuce-light font-bold">▼</span>{" "}
              Biggest slide:{" "}
              <Link
                href={`/cities/${slider.slug}`}
                className="font-medium text-gray-900 dark:text-white hover:text-ketchup dark:hover:text-mustard"
              >
                {slider.name}
              </Link>
              , down {spots(slider.spots)} to #{slider.rank} (from #{slider.prevRank}).{" "}
            </>
          )}
          <span className="text-gray-400">
            {held} of {total} {total === 1 ? "city" : "cities"} held their spot.
          </span>
        </p>
      ) : (
        <p className="text-sm text-gray-700 dark:text-gray-300">
          No rank changes. All {total} cities held their spot.
        </p>
      )}
      {longest ? (
        <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed mt-1">
          Longest reign:{" "}
          <Link
            href={`/cities/${longest.slug}`}
            className="font-medium text-gray-900 dark:text-white hover:text-ketchup dark:hover:text-mustard"
          >
            {longest.name}
          </Link>
          , #{longest.rank} for {longest.streak} straight prints.
          {showBottom && bottom ? (
            <>
              {" "}
              Steadiest bottom:{" "}
              <Link
                href={`/cities/${bottom.slug}`}
                className="font-medium text-gray-900 dark:text-white hover:text-ketchup dark:hover:text-mustard"
              >
                {bottom.name}
              </Link>
              , #{bottom.rank} for {bottom.streak} prints.
            </>
          ) : null}
        </p>
      ) : null}
      <RecordPrintLine direction="high" cities={records.highs} />
      <RecordPrintLine direction="low" cities={records.lows} />
    </div>
  );
}

function RecordPrintLine({
  direction,
  cities,
}: {
  direction: "high" | "low";
  cities: CityRecordPrint[];
}) {
  const tokens = recordPrintTokens(direction, cities);
  if (!tokens) return null;
  return (
    <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed mt-1">
      {tokens.map((token, i) =>
        token.type === "city" ? (
          <Link
            key={token.slug}
            href={`/cities/${token.slug}`}
            className="font-medium text-gray-900 dark:text-white hover:text-ketchup dark:hover:text-mustard"
          >
            {token.name}
          </Link>
        ) : (
          <Fragment key={`${token.type}-${i}`}>{token.text}</Fragment>
        ),
      )}
    </p>
  );
}

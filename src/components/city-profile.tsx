"use client";

import { closure, evidenceStatus } from "@/lib/quality";
import { chainForRow } from "@/lib/chain-items";
import type { CityDashboardData, RawPrice } from "@/lib/types";
import {
  getDirectionsUrl,
  restaurantAnchorIds,
  getRestaurantUrl,
  sortPricesForTable,
  summarizePriceTiers,
  type CityTierStanding,
  type PriceTier,
} from "@/lib/restaurant-utils";
import { trackEvent, trackedLinkProps } from "@/lib/analytics";
import { getMinimumWage } from "@/lib/wages";
import { burgersPerHour } from "@/lib/purchasing-power-rank";
import {
  buildCityRead,
  buildMomentumReadout,
  buildTapeStory,
  buildTradingRange,
  buildTradingRangeStory,
  formatInceptionDelta,
  formatInceptionPercent,
  formatTapeWeek,
  formatTapeWeekWithYear,
  sliceRecentTape,
  type InceptionReadout,
} from "@/lib/city-readout";
import { TrendArrow } from "./ui/trend-arrow";
import { CandlestickChart } from "./candlestick-chart";
import { BurgerSpotlight } from "./burger-spotlight";
import Link from "next/link";
import { ShareStrip } from "./share-strip";
import { Breadcrumbs } from "./breadcrumbs";
import { buildCityCaption, cityShareUrl } from "@/lib/share";
import { buildSameStoreCheck, buildSameStoreStory } from "@/lib/same-store";
import type { RankLadder } from "@/lib/rank-ladder";
import { RankLadderBlock } from "./rank-ladder";
import { isNewCity, trackedPrintCount } from "@/lib/city-tenure";
import { NewCityBadge } from "./new-city-badge";
import { NewsletterForm } from "./newsletter-form";
import { citySubscribeSource } from "@/lib/subscribe-copy";
import {
  buildCityCostSentence,
  type CityCostSentence,
} from "@/lib/city-meta";

export interface PeerCity {
  name: string;
  state: string;
  slug: string;
  bpi: number;
}

interface CityProfileProps {
  budget: number;
  data: CityDashboardData;
  nationalAvg: number | null;
  rank: number;
  totalCities: number;
  peerCities?: PeerCity[];
  tierStandings?: Partial<Record<PriceTier, CityTierStanding>>;
  rankLadder?: RankLadder | null;
  rankHistoryLine?: string | null;
  /** Null when this city has no minimum-wage row. */
  purchasingPowerRankLine?: string | null;
  /** Null when this city has fewer than two tracked prints. */
  inceptionReadout?: InceptionReadout | null;
}

function inceptionTone(delta: number): string {
  if (delta > 0) return "text-negative dark:text-red-400";
  if (delta < 0) return "text-lettuce dark:text-lettuce-light";
  return "text-gray-500";
}

function LocalTrend({ history }: {history:CityDashboardData["history"]}) {
  const recent=history.slice(-12);
  if(recent.length<3) return null;
  const values=recent.map(row=>row.bpi_score);
  const max=Math.max(...values);
  const min=Math.min(...values);
  const week=(date:string)=>Date.parse(date.slice(0,10)+"T00:00:00Z")/604800000;
  const start=week(recent[0].week_of);
  const span=week(recent[recent.length-1].week_of)-start;
  if(!(span>0))return null;
  const points=recent.map((row,i)=>({
    label:formatTapeWeek(row.week_of), price:values[i], week:week(row.week_of),
    x:6+388*(week(row.week_of)-start)/span, y:max===min?42:76-68*(values[i]-min)/(max-min)
  }));
  return <figure className="local-trend">
    <figcaption>Last {points.length} prints · ${min.toFixed(2)} to ${max.toFixed(2)}</figcaption>
    <svg viewBox="0 0 400 86" role="img" aria-label="City index by week. Missing weeks appear as gaps.">
      {[8,42,76].map(y=><path key={y} d={"M0 "+y+"h400"} stroke="var(--line)" />)}
      {points.map((point,i)=><g key={point.week}>
        {i>0 && point.week-points[i-1].week===1 && <line x1={points[i-1].x} y1={points[i-1].y} x2={point.x} y2={point.y} stroke="var(--teal)" strokeWidth="2.5"/>}
        <circle cx={point.x} cy={point.y} r={i===points.length-1?5:3} fill={i===points.length-1?"var(--signal)":"var(--teal)"}>
          <title>{point.label+" · $"+point.price.toFixed(2)}</title>
        </circle>
      </g>)}
    </svg>
    <div><span>{points[0].label}</span><a href="#local-history">Full chart ↓</a><span>{points[points.length-1].label}</span></div>
  </figure>;
}

function CityCostAnswer({ sentence }: { sentence: CityCostSentence | null }) {
  if (!sentence) return null;
  return (
    <section
      aria-labelledby="city-burger-cost"
      className="mt-8 max-w-3xl border-l-2 border-ketchup pl-4 dark:border-mustard"
    >
      <h2
        id="city-burger-cost"
        className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-ketchup dark:text-mustard"
      >
        {`How much is a burger in ${sentence.city}?`}
      </h2>
      <p className="text-base leading-relaxed text-gray-800 dark:text-gray-200">
        {sentence.beforeRank}
        {sentence.rankLabel ? (
          <Link
            href="/rankings"
            className="text-ketchup hover:underline dark:text-mustard"
          >
            {sentence.rankLabel}
          </Link>
        ) : null}
        {sentence.afterRank}
      </p>
    </section>
  );
}

function findWebsite(name: string, prices: RawPrice[]): string | null {
  const match = prices.find((p) => p.restaurant === name && p.website);
  return match?.website ?? null;
}

/**
 * Burger name cell. A tracked chain item (Big Mac, ShackBurger) links to its
 * city-by-city price page; every other burger stays plain text.
 */
function ChainBurgerCell({ row }: { row: RawPrice }) {
  const chain = chainForRow(row);
  if (!chain) {
    return (
      <span className="text-sm text-gray-600 dark:text-gray-300 truncate">
        {row.burger}
      </span>
    );
  }
  return (
    <span className="min-w-0 text-sm text-gray-600 dark:text-gray-300">
      <span className="block truncate">{row.burger}</span>
      <Link
        href={`/prices/${chain.slug}`}
        title={`Compare ${chain.label} prices across cities`}
        className="block text-[11px] text-ketchup dark:text-mustard hover:underline whitespace-nowrap"
      >
        Compare cities &rarr;
      </Link>
    </span>
  );
}

export function CityProfile({
  budget,
  data,
  nationalAvg,
  rank,
  totalCities,
  peerCities = [],
  tierStandings = {},
  rankLadder = null,
  rankHistoryLine = null,
  purchasingPowerRankLine = null,
  inceptionReadout = null,
}: CityProfileProps) {
  const { city, currentSnapshot } = data;
  const spotlight=data.spotlight && !closure(city.slug,data.spotlight.restaurant_name) ? data.spotlight : null;
  const bpi = currentSnapshot?.bpi_score ?? null;
  const change = currentSnapshot?.change_pct ?? null;
  const rawPrices = (currentSnapshot?.raw_prices ?? []) as RawPrice[];

  // Sort prices by category then price
  const sortedPrices = sortPricesForTable(rawPrices);
  const flagged = (p:RawPrice) => !!closure(city.slug,p.restaurant);
  const underTen = sortedPrices.filter(p=>!flagged(p) && p.price>0 && p.price<=10);
  const affordable = sortedPrices.filter(p=>!flagged(p) && p.price>0 && p.price<=budget).sort((a,b)=>a.price-b.price);
  const budgetUrl = cityShareUrl(city.slug)+"?budget="+budget+"&utm_source=reader&utm_medium=share#budget";
  const rowIds = restaurantAnchorIds(sortedPrices.map((p) => p.restaurant));
  const rowIdFor = (name: string): string | null => {
    const i = sortedPrices.findIndex((p) => p.restaurant === name);
    return i >= 0 ? rowIds[i] : null;
  };

  const diffFromNational =
    bpi !== null && nationalAvg !== null
      ? Math.round(((bpi - nationalAvg) / nationalAvg) * 1000) / 10
      : null;

  const theRead = buildCityRead({
    name: city.name,
    bpi,
    changePct: change,
    rank,
    totalCities,
    nationalAvg,
    diffFromNational,
  });

  // Reuse the same ascending history the candlestick chart already charts.
  const tapePrints = sliceRecentTape(data.history, 5);
  const tapeStory = buildTapeStory(city.name, tapePrints);

  const tradingRange = buildTradingRange(data.history);
  const tradingRangeStory = tradingRange
    ? buildTradingRangeStory(city.name, tradingRange)
    : null;
  const momentum = buildMomentumReadout(data.history);

  const tierSummary = summarizePriceTiers(rawPrices);

  const sameStore = buildSameStoreCheck(
    rawPrices,
    (data.previousSnapshot?.raw_prices ?? []) as RawPrice[],
  );
  const sameStoreStory = sameStore
    ? buildSameStoreStory(city.name, sameStore, change)
    : null;
  const prevWeekLabel = data.previousSnapshot
    ? formatTapeWeek(data.previousSnapshot.week_of)
    : null;
  const curWeekLabel = currentSnapshot
    ? formatTapeWeek(currentSnapshot.week_of)
    : null;

  const showNew = isNewCity(trackedPrintCount(data.history));
  const wage = getMinimumWage(city.slug, currentSnapshot?.week_of ?? null);
  const burgersPerHourValue =
    wage && bpi != null ? burgersPerHour(wage.min_wage, bpi) : null;

  return (
    <div className="city-paper desk">
      {/* Breadcrumb — mirrors BreadcrumbList JSON-LD */}
      <Breadcrumbs
        className="mb-8"
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Cities", path: "/cities" },
          { name: `${city.name}, ${city.state}`, path: `/cities/${city.slug}` },
        ]}
      />

      {/* Hero */}
      <nav aria-label="City sections" className="section-nav">{sortedPrices.length>0 && <><a href="#budget">Budget</a><a href="#menu">Full menu</a></>}{sameStore && sameStoreStory && <a href="#same-store">Same-store check</a>}<a href="#local-history">Price history</a><a href="/rankings">All rankings ↗</a></nav>
      <div className="city-opening"><div className="city-quote">
        <div className="stamp">City market · Weighted index</div>
        <div className="flex flex-wrap items-end gap-4 mb-4">
          <h1 className="font-headline text-4xl md:text-6xl text-gray-900 dark:text-white">
            {city.name}
          </h1>
          <span className="text-xl text-gray-400 dark:text-gray-500 mb-1">
            {city.state}
          </span>
          {showNew ? <NewCityBadge withNote /> : null}
        </div>

        <div className="flex flex-wrap items-center gap-6">
          {bpi !== null ? (
            <span className="bpi-number text-5xl md:text-7xl font-bold text-ketchup dark:text-mustard">
              ${bpi.toFixed(2)}
            </span>
          ) : (
            <span className="text-2xl text-gray-400">Collecting data...</span>
          )}

          <div className="flex flex-col gap-1">
            {change !== null && change !== 0 && (
              <span
                className={`bpi-number text-lg font-bold ${
                  change > 0
                    ? "text-negative dark:text-red-400"
                    : "text-lettuce dark:text-lettuce-light"
                }`}
              >
                {change > 0 ? "+" : ""}
                {change.toFixed(1)}% index change
              </span>
            )}
            {rank > 0 && (
              <span className="text-sm text-gray-400">
                #{rank} of {totalCities} cities
              </span>
            )}
          </div>
        </div>

        {currentSnapshot && currentSnapshot.avg_price > 0 && <p className="mt-4">
          The estimated average burger price in {city.name} is <strong>${currentSnapshot.avg_price.toFixed(2)}</strong> across {currentSnapshot.sample_size} listings, counting each burger equally.{" "}
          {underTen.length>0 && <Link href={"/cities/"+city.slug+"?budget=10#budget"} className="underline"
            onClick={()=>trackEvent("budget_open",{city:city.slug,budget:10,source:"city_answer"})}>
            See {underTen.length} {underTen.length===1?"burger":"burgers"} at $10 or less →
          </Link>}
        </p>}
        <CityCostAnswer
          sentence={buildCityCostSentence({
            name: city.name,
            slug: city.slug,
            bpi,
            changePct: change,
            weekOf: currentSnapshot?.week_of ?? null,
            cheapestPrice: currentSnapshot?.cheapest_price ?? null,
            cheapestRestaurant: currentSnapshot?.cheapest_restaurant ?? null,
            rank,
            printedCities: totalCities,
          })}
        />
        <LocalTrend history={data.history} />
        </div><div>
        {sortedPrices.length>0 && <section id="budget" className="local-board">
          <div className="stamp accent">{currentSnapshot?.week_of.slice(0,10)} · {sortedPrices.length} menu listings</div>
          <h2>What ${budget} buys in {city.name}</h2>
          <p className="mb-3 text-sm">Prices are estimates unless marked menu checked. Confirm the price and location before visiting.</p>
          <form action={"/cities/"+city.slug+"#budget"} onSubmit={e=>trackEvent("budget_used",{city:city.slug,budget:Number(new FormData(e.currentTarget).get("budget"))})}>
            <label>Budget <select name="budget" defaultValue={budget}>{[7,10,15,20,25].map(n=><option value={n} key={n}>${n}</option>)}</select></label>
            <button className="px-4 py-3 font-bold underline">Apply</button>
          </form>
          {sortedPrices.some(flagged) && <p role="note">The published index includes {sortedPrices.filter(flagged).map(p=>p.restaurant).join(", ")}. These venues were reported closed and excluded from recommendations. <Link href="/about#corrections">Sources and corrections →</Link></p>}
          {affordable.length===0 && <p>No listings within this budget.</p>}
          {affordable.map(p=><a key={rowIds[sortedPrices.indexOf(p)]} onClick={()=>trackEvent("menu_item_open",{city:city.slug,budget,restaurant:p.restaurant})} href={"#"+rowIds[sortedPrices.indexOf(p)]}>
            <span>{p.restaurant}<small>{p.burger}</small></span><b>${p.price.toFixed(2)} →</b>
          </a>)}
          {sameStore && <p className="mt-4">{sameStore.rows.length} restaurants also appeared in the previous sample. <a href="#same-store">Check the comparison →</a></p>}
        </section>}
        {affordable.length>0 && <ShareStrip label="Share this budget" shareUrl={budgetUrl} caption={city.name+" · "+currentSnapshot?.week_of.slice(0,10)+" · "+affordable.length+" burger listings at $"+budget+" or less. "+budgetUrl} />}

      </div>

      </div>
      {/* Restaurant Price Table */}
      {sortedPrices.length > 0 ? (
        <section id="menu" className="menu-table">
          <div className="flex items-center gap-3 mb-6">

            <div>
              <h2 className="font-headline text-2xl text-ketchup dark:text-mustard leading-none">
                Restaurant Prices
              </h2>
              <p className="text-xs text-gray-400 mt-1">
                {sortedPrices.length} restaurants sampled this week
              </p>
            </div>
          </div>

          {tierSummary.length > 0 && (
            <div
              className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4"
              aria-label={`${city.name} burger prices by tier this week`}
            >
              {tierSummary.map((t) => (
                <div
                  key={t.tier}
                  className="bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter px-5 py-4"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[10px] uppercase tracking-widest text-gray-400 font-medium">
                      {t.label}
                    </span>
                    <span className="text-[10px] text-gray-400">
                      {t.count} {t.count === 1 ? "spot" : "spots"}
                    </span>
                  </div>
                  <div className="bpi-number text-2xl font-bold text-gray-900 dark:text-white mt-1">
                    ${t.avg.toFixed(2)}
                    <span className="text-xs font-normal text-gray-400 ml-1">avg</span>
                  </div>
                  <div className="bpi-number text-xs text-gray-500 dark:text-gray-400 mt-1">
                    {t.count > 1
                      ? `Range ${t.low.toFixed(2)} to ${t.high.toFixed(2)}`
                      : "Single sample this week"}
                  </div>
                  {(() => {
                    const st = tierStandings[t.tier];
                    if (!st || st.of < 2) return null;
                    const flat = Math.abs(st.diffPct) < 0.5;
                    const tone = flat
                      ? "text-gray-500 dark:text-gray-400"
                      : st.diffPct < 0
                        ? "text-lettuce dark:text-lettuce-light"
                        : "text-ketchup dark:text-mustard";
                    return (
                      <div className="mt-3 pt-3 border-t border-gray-100 dark:border-grill-lighter text-xs">
                        <div className={`bpi-number font-medium ${tone}`}>
                          {flat
                            ? "In line with"
                            : `${Math.abs(st.diffPct).toFixed(1)}% ${st.diffPct < 0 ? "below" : "above"}`}{" "}
                          the {st.of}-city avg ($
                          {st.nationalAvg.toFixed(2)})
                        </div>
                        <Link
                          href="/rankings#tier-rankings-heading"
                          className="text-gray-400 hover:text-ketchup dark:hover:text-mustard hover:underline"
                        >
                          #{st.rank} cheapest of {st.of} for {t.label.toLowerCase()}
                        </Link>
                      </div>
                    );
                  })()}
                </div>
              ))}
            </div>
          )}

          <div className="bg-white dark:bg-grill-light rounded-3xl border border-gray-200 dark:border-grill-lighter overflow-hidden">
            <div className="menu-row grid grid-cols-[1fr_1fr_5rem_6rem] gap-2 px-6 py-3 border-b border-gray-100 dark:border-grill-lighter text-[10px] uppercase tracking-widest text-gray-400 font-medium">
              <span>Restaurant</span>
              <span>Burger</span>
              <span className="text-right">Price</span>
              <span className="text-right">Type</span>
            </div>
            {sortedPrices.map((p, i) => flagged(p) ? <div key={rowIds[i]} id={rowIds[i]} className="p-5">{p.restaurant} · Reported closed · excluded from picks</div> : (
              <div
                key={`${p.restaurant}-${i}`}
                id={rowIds[i]}
                className="menu-row grid grid-cols-[1fr_1fr_5rem_6rem] gap-2 px-6 py-3 border-b border-gray-50 dark:border-grill-lighter/50 last:border-b-0 items-center scroll-mt-24 target:bg-mustard/10"
              >
                <span className="min-w-0 flex flex-col">
                  <a
                    href={getRestaurantUrl(
                      p.restaurant,
                      city.name,
                      city.state,
                      p.website,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    {...trackedLinkProps("outbound_click", city.name, p.restaurant)}
                    className="text-sm font-medium text-gray-900 dark:text-white truncate hover:text-ketchup dark:hover:text-mustard transition-colors underline decoration-dotted underline-offset-2"
                  >
                    {p.restaurant}
                  </a>
                  <small>{evidenceStatus(p)}{p.observed_at?" · "+p.observed_at.slice(0,10):""}</small>
                  <span className="self-start flex gap-3">
                  <a
                    href={getDirectionsUrl(p.restaurant, city.name, city.state)}
                    target="_blank"
                    rel="noopener"
                    aria-label={`Get directions to ${p.restaurant}`}
                    {...trackedLinkProps("directions_click", city.name, p.restaurant)}
                    className="py-1 text-[10px] uppercase tracking-wider text-gray-400 hover:text-ketchup dark:hover:text-mustard transition-colors"
                  >
                    Directions →
                  </a>
                  <a
                    href={`#${rowIds[i]}`}
                    aria-label={`Link to ${p.restaurant}'s price`}
                    title="Link to this price"
                    className="py-1 text-[10px] uppercase tracking-wider text-gray-300 dark:text-gray-500 hover:text-ketchup dark:hover:text-mustard transition-colors"
                  >
                    Link #
                  </a>
                  </span>
                </span>
                <ChainBurgerCell row={p} />
                <span className="bpi-number text-sm font-bold text-right text-gray-900 dark:text-white">
                  ${p.price.toFixed(2)}
                </span>
                <span className="text-right">
                  <span
                    className={`text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full ${
                      p.category === "fast_food"
                        ? "bg-yellow-50 text-yellow-800 dark:bg-yellow-950/30 dark:text-yellow-400"
                        : p.category === "premium"
                          ? "bg-purple-50 text-purple-600 dark:bg-purple-950/30 dark:text-purple-400"
                          : "bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400"
                    }`}
                  >
                    {p.category === "fast_food"
                      ? "Fast"
                      : p.category === "premium"
                        ? "Premium"
                        : "Casual"}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <div className="mt-10 text-center py-12 bg-white dark:bg-grill-light rounded-3xl border border-gray-200 dark:border-grill-lighter">
          <p className="text-gray-400 text-lg">No price data yet</p>
          <p className="text-gray-300 dark:text-gray-500 text-sm mt-2">
            Data will be collected on the next weekly update
          </p>
        </div>
      )}

      {/* SAME-STORE CHECK — carried-over restaurants only, separates price moves from basket mix */}
      {sameStore && sameStoreStory && (
        <div
          id="same-store"
          className="bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter p-6 mb-8 scroll-mt-24"
        >
          <div className="flex items-center justify-between gap-3 mb-3">
            <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-ketchup dark:text-mustard">
              Same-Store Check
            </span>
            <span className="text-[10px] uppercase tracking-widest text-gray-400 font-medium">
              {prevWeekLabel} → {curWeekLabel}
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 mb-3">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-gray-400">
                Headline WoW
              </div>
              <div className="mt-0.5">
                <TrendArrow change={change} size="sm" />
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-gray-400">
                Same-store avg
              </div>
              <div className="mt-0.5">
                {sameStore.avgChangePct == null ? (
                  <span className="text-sm text-gray-400">n/a</span>
                ) : (
                  <TrendArrow change={sameStore.avgChangePct} size="sm" />
                )}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-gray-400">
                Basket
              </div>
              <div className="mt-0.5 text-sm text-gray-700 dark:text-gray-300">
                {sameStore.rows.length} carried · {sameStore.newCount} new ·{" "}
                {sameStore.droppedCount} out
              </div>
            </div>
          </div>
          <p className="text-sm md:text-[15px] text-gray-700 dark:text-gray-300 leading-relaxed">
            {sameStoreStory}
          </p>
          {sameStore.rows.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wider text-gray-400 text-left">
                    <th className="py-2 pr-4 font-medium">Restaurant</th>
                    <th className="py-2 pr-4 font-medium text-right">{prevWeekLabel}</th>
                    <th className="py-2 pr-4 font-medium text-right">{curWeekLabel}</th>
                    <th className="py-2 font-medium text-right">Move</th>
                  </tr>
                </thead>
                <tbody>
                  {sameStore.rows.map((row) => (
                    <tr
                      key={row.restaurant}
                      className="border-t border-gray-100 dark:border-grill-lighter"
                    >
                      <td className="py-2 pr-4">
                        <div className="text-gray-900 dark:text-white">{row.restaurant}</div>
                        <div className="text-xs text-gray-400">
                          {row.burger}
                          {row.previousBurger ? ` (was ${row.previousBurger})` : ""}
                        </div>
                      </td>
                      <td className="py-2 pr-4 text-right bpi-number text-gray-500 dark:text-gray-400">
                        ${row.previous.toFixed(2)}
                      </td>
                      <td className="py-2 pr-4 text-right bpi-number text-gray-900 dark:text-white">
                        ${row.current.toFixed(2)}
                      </td>
                      <td className="py-2 text-right">
                        <TrendArrow change={row.changePct} size="sm" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-xs text-gray-400">
            Same-store compares only restaurants priced both weeks. The headline BPI is
            tier-weighted across the full weekly sample.{" "}
            <Link href="/about#methodology" className="text-ketchup dark:text-mustard hover:underline">
              How we print
            </Link>
            .
          </p>
        </div>
      )}

      <div className="city-notes">
      {/* National Average Comparison */}
      {diffFromNational !== null && nationalAvg !== null && (
        <div className="bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter p-6 mb-8">
          <div className="flex items-center gap-3 mb-3">
            <span className="text-lg">🇺🇸</span>
            <h2 className="font-headline text-lg text-gray-900 dark:text-white">
              vs National Average
            </h2>
          </div>
          <div className="flex items-baseline gap-3">
            <span className="bpi-number text-2xl font-bold text-gray-900 dark:text-white">
              ${nationalAvg.toFixed(2)}
            </span>
            <span className="text-gray-400">national avg</span>
            <span className="text-gray-300 dark:text-gray-600">&rarr;</span>
            <span
              className={`bpi-number text-lg font-bold ${
                diffFromNational > 0
                  ? "text-negative dark:text-red-400"
                  : diffFromNational < 0
                    ? "text-lettuce dark:text-lettuce-light"
                    : "text-gray-400"
              }`}
            >
              {city.name} is {Math.abs(diffFromNational)}%{" "}
              {diffFromNational > 0
                ? "above"
                : diffFromNational < 0
                  ? "below"
                  : "at"}{" "}
              average
            </span>
          </div>
        </div>
      )}

      {/* THE READ */}
      {theRead && (
        <div className="bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter p-6 mb-8">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-ketchup dark:text-mustard">
              The Read
            </span>
          </div>
          <p className="text-base md:text-lg text-gray-800 dark:text-gray-200 leading-relaxed">
            {theRead}
          </p>
        </div>
      )}

      </div>
      <NewsletterForm
        variant="compact"
        source={citySubscribeSource(city.slug)}
        className="mb-8"
      />

      <div id="local-history">
      <Link className="underline" href={"/history?city="+city.slug+"&vs="+(city.slug==="new-york-ny"?"chicago-il":"new-york-ny")}>Compare {city.name} price history with another city →</Link>
      <CandlestickChart cities={[data]} />

      </div>
      <div className="city-history">
      {/* ON THE TAPE — recent weeks WoW strip (same history as chart) */}
      {tapePrints.length >= 2 && (
        <div className="bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter p-6 mb-8">
          <div className="flex items-center justify-between gap-3 mb-4">
            <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-ketchup dark:text-mustard">
              On the Tape
            </span>
            <span className="text-[10px] uppercase tracking-widest text-gray-400 font-medium">
              Last {tapePrints.length} weeks
            </span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1" role="region" aria-label="Recent weekly index values" tabIndex={0}>
            {tapePrints.map((print, i) => {
              const isLatest = i === tapePrints.length - 1;
              return (
                <div
                  key={print.weekOf}
                  className={`flex-shrink-0 min-w-[6.5rem] rounded-xl border px-3 py-2.5 ${
                    isLatest
                      ? "border-ketchup/30 dark:border-mustard/30 bg-ketchup/5 dark:bg-mustard/5"
                      : "border-gray-100 dark:border-grill-lighter bg-gray-50/80 dark:bg-grill/40"
                  }`}
                >
                  <div className="text-[10px] uppercase tracking-wider text-gray-400 mb-1">
                    {formatTapeWeek(print.weekOf)}
                  </div>
                  <div
                    className={`bpi-number text-lg font-bold ${
                      isLatest
                        ? "text-ketchup dark:text-mustard"
                        : "text-gray-900 dark:text-white"
                    }`}
                  >
                    ${print.bpi.toFixed(2)}
                  </div>
                  <div className="mt-1">
                    {i === 0 && print.changePct == null ? (
                      <span className="text-[10px] text-gray-400">open</span>
                    ) : (
                      <TrendArrow change={print.changePct} size="sm" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {tapeStory && (
            <p className="mt-4 text-sm md:text-[15px] text-gray-700 dark:text-gray-300 leading-relaxed">
              {tapeStory}
            </p>
          )}
          {tradingRange && tradingRangeStory && (
            <div
              id="trading-range"
              className="mt-5 pt-4 border-t border-gray-100 dark:border-grill-lighter scroll-mt-24"
            >
              <div className="flex items-center justify-between gap-3 mb-3">
                <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-gray-500 dark:text-gray-400">
                  Trading Range
                </span>
                <span className="text-[10px] uppercase tracking-widest text-gray-400 font-medium">
                  {tradingRange.weeks} weeks tracked
                </span>
              </div>
              <div className="flex items-end justify-between gap-3 text-xs">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-gray-400">
                    Low &middot; {formatTapeWeek(tradingRange.low.weekOf)}
                  </div>
                  <div className="bpi-number text-base font-bold text-lettuce dark:text-lettuce-light">
                    ${tradingRange.low.bpi.toFixed(2)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider text-gray-400">
                    High &middot; {formatTapeWeek(tradingRange.high.weekOf)}
                  </div>
                  <div className="bpi-number text-base font-bold text-negative dark:text-red-400">
                    ${tradingRange.high.bpi.toFixed(2)}
                  </div>
                </div>
              </div>
              <div
                className="relative mt-2 h-2 rounded-full bg-gradient-to-r from-lettuce/30 via-gray-200 to-negative/30 dark:via-grill-lighter"
                role="img"
                aria-label={`Latest $${tradingRange.last.bpi.toFixed(2)} within a range of $${tradingRange.low.bpi.toFixed(2)} to $${tradingRange.high.bpi.toFixed(2)}`}
              >
                <span
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-4 w-4 rounded-full border-2 border-white dark:border-grill bg-ketchup dark:bg-mustard shadow"
                  style={{ left: `${Math.min(100, Math.max(0, tradingRange.position * 100))}%` }}
                />
              </div>
              <p className="mt-3 text-sm md:text-[15px] text-gray-700 dark:text-gray-300 leading-relaxed">
                {tradingRangeStory}
              </p>
            </div>
          )}
          {(momentum.streakLine || momentum.averageLine) && (
            <div
              id="momentum"
              className="mt-5 pt-4 border-t border-gray-100 dark:border-grill-lighter scroll-mt-24"
            >
              <div className="mb-2">
                <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-gray-500 dark:text-gray-400">
                  Momentum
                </span>
              </div>
              {momentum.streakLine && (
                <p className="text-sm md:text-[15px] font-medium text-gray-900 dark:text-white leading-relaxed">
                  {momentum.streakLine}
                </p>
              )}
              {momentum.averageLine && (
                <p
                  className={`text-sm md:text-[15px] text-gray-700 dark:text-gray-300 leading-relaxed${
                    momentum.streakLine ? " mt-1" : ""
                  }`}
                >
                  {momentum.averageLine}
                </p>
              )}
            </div>
          )}
          {inceptionReadout && (
            <div
              id="since-tracking-began"
              className="mt-5 pt-4 border-t border-gray-100 dark:border-grill-lighter scroll-mt-24"
            >
              <div className="flex items-center justify-between gap-3 mb-3">
                <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-gray-500 dark:text-gray-400">
                  Since Tracking Began
                </span>
                <span className="text-[10px] uppercase tracking-widest text-gray-400 font-medium">
                  #{inceptionReadout.rank} of {inceptionReadout.total} ranked
                </span>
              </div>
              <div className="flex items-end justify-between gap-3 text-xs">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-gray-400">
                    First &middot; {formatTapeWeekWithYear(inceptionReadout.first.weekOf)}
                  </div>
                  <div className="bpi-number text-base font-bold text-gray-900 dark:text-white">
                    ${inceptionReadout.first.bpi.toFixed(2)}
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-[10px] uppercase tracking-wider text-gray-400">
                    Change
                  </div>
                  <div
                    className={`bpi-number text-base font-bold ${inceptionTone(inceptionReadout.delta)}`}
                  >
                    {formatInceptionDelta(inceptionReadout.delta)}
                  </div>
                  <div
                    className={`bpi-number text-xs font-semibold ${inceptionTone(inceptionReadout.delta)}`}
                  >
                    {formatInceptionPercent(inceptionReadout.changePct)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider text-gray-400">
                    Latest &middot; {formatTapeWeekWithYear(inceptionReadout.latest.weekOf)}
                  </div>
                  <div className="bpi-number text-base font-bold text-ketchup dark:text-mustard">
                    ${inceptionReadout.latest.bpi.toFixed(2)}
                  </div>
                </div>
              </div>
              <p className="mt-3 text-sm md:text-[15px] text-gray-700 dark:text-gray-300 leading-relaxed">
                {inceptionReadout.sentence}
              </p>
            </div>
          )}
        </div>
      )}

      </div>
      {/* Value Trade / Premium Print (+ BOTW when present) */}
      {currentSnapshot && !closure(city.slug,currentSnapshot.most_expensive_restaurant) && !closure(city.slug,currentSnapshot.cheapest_restaurant) && (
        <div className="bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter p-6 mb-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="text-center p-4 rounded-2xl bg-lettuce/5 dark:bg-lettuce/10 border border-lettuce/10">
              <div className="text-[10px] uppercase tracking-widest text-lettuce dark:text-lettuce-light font-medium mb-2">
                Value Trade
              </div>
              <div className="bpi-number text-2xl font-bold text-lettuce dark:text-lettuce-light">
                ${currentSnapshot.cheapest_price.toFixed(2)}
              </div>
              <div
                className="text-xs truncate mt-1"
                title={currentSnapshot.cheapest_restaurant}
              >
                <a
                  href={getRestaurantUrl(
                    currentSnapshot.cheapest_restaurant,
                    city.name,
                    city.state,
                    findWebsite(currentSnapshot.cheapest_restaurant, rawPrices),
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  {...trackedLinkProps("outbound_click", city.name, currentSnapshot.cheapest_restaurant)}
                  className="text-gray-400 hover:text-lettuce dark:hover:text-lettuce-light transition-colors underline decoration-dotted underline-offset-2"
                >
                  {currentSnapshot.cheapest_restaurant}
                </a>
              </div>
              <a
                href={getDirectionsUrl(currentSnapshot.cheapest_restaurant, city.name, city.state)}
                target="_blank"
                rel="noopener"
                aria-label={`Get directions to ${currentSnapshot.cheapest_restaurant}`}
                {...trackedLinkProps("directions_click", city.name, currentSnapshot.cheapest_restaurant)}
                className="inline-block mt-1 py-1 text-[10px] uppercase tracking-wider text-gray-400 hover:text-lettuce dark:hover:text-lettuce-light transition-colors"
              >
                Directions →
              </a>
              {rowIdFor(currentSnapshot.cheapest_restaurant) && (
                <a
                  href={`#${rowIdFor(currentSnapshot.cheapest_restaurant)}`}
                  className="inline-block mt-1 ml-3 py-1 text-[10px] uppercase tracking-wider text-gray-400 hover:text-lettuce dark:hover:text-lettuce-light transition-colors"
                >
                  In table ↓
                </a>
              )}
            </div>
            <div className="text-center p-4 rounded-2xl bg-negative/5 dark:bg-negative/10 border border-negative/10">
              <div className="text-[10px] uppercase tracking-widest text-negative dark:text-red-400 font-medium mb-2">
                Premium Print
              </div>
              <div className="bpi-number text-2xl font-bold text-negative dark:text-red-400">
                ${currentSnapshot.most_expensive_price.toFixed(2)}
              </div>
              <div
                className="text-xs truncate mt-1"
                title={currentSnapshot.most_expensive_restaurant}
              >
                <a
                  href={getRestaurantUrl(
                    currentSnapshot.most_expensive_restaurant,
                    city.name,
                    city.state,
                    findWebsite(
                      currentSnapshot.most_expensive_restaurant,
                      rawPrices,
                    ),
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  {...trackedLinkProps("outbound_click", city.name, currentSnapshot.most_expensive_restaurant)}
                  className="text-gray-400 hover:text-negative dark:hover:text-red-400 transition-colors underline decoration-dotted underline-offset-2"
                >
                  {currentSnapshot.most_expensive_restaurant}
                </a>
              </div>
              <a
                href={getDirectionsUrl(currentSnapshot.most_expensive_restaurant, city.name, city.state)}
                target="_blank"
                rel="noopener"
                aria-label={`Get directions to ${currentSnapshot.most_expensive_restaurant}`}
                {...trackedLinkProps("directions_click", city.name, currentSnapshot.most_expensive_restaurant)}
                className="inline-block mt-1 py-1 text-[10px] uppercase tracking-wider text-gray-400 hover:text-negative dark:hover:text-red-400 transition-colors"
              >
                Directions →
              </a>
              {rowIdFor(currentSnapshot.most_expensive_restaurant) && (
                <a
                  href={`#${rowIdFor(currentSnapshot.most_expensive_restaurant)}`}
                  className="inline-block mt-1 ml-3 py-1 text-[10px] uppercase tracking-wider text-gray-400 hover:text-negative dark:hover:text-red-400 transition-colors"
                >
                  In table ↓
                </a>
              )}
            </div>
          </div>
          <BurgerSpotlight
            spotlight={spotlight}
            cityName={city.name}
            cityState={city.state}
            rawPrices={rawPrices}
          />
        </div>
      )}

      {/* Spotlight-only fallback (no snapshot extremes) */}
      {!currentSnapshot && spotlight && (
        <div className="bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter p-6 mb-8">
          <BurgerSpotlight
            spotlight={spotlight}
            cityName={city.name}
            cityState={city.state}
            rawPrices={rawPrices}
          />
        </div>
      )}

      {/* Local Purchasing Power */}
      {wage && burgersPerHourValue != null && (
        <div className="bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter p-6 mb-8">
          <div className="flex items-center gap-3 mb-4">
            <span className="text-lg">💪</span>
            <div>
              <h2 className="font-headline text-lg text-gray-900 dark:text-white">
                Local Purchasing Power
              </h2>
              <p className="text-xs text-gray-400 mt-0.5">
                Min wage vs the local BPI print
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-6">
            <div>
              <span className="bpi-number text-3xl font-bold text-ketchup dark:text-mustard">
                {burgersPerHourValue.toFixed(1)}
              </span>
              <span className="text-sm text-gray-400 ml-2 uppercase tracking-wider">
                burgers/hr
              </span>
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-400">
              ${wage.min_wage.toFixed(2)}/hr {wage.source} min wage buys{" "}
              {burgersPerHourValue.toFixed(1)} of the ${bpi!.toFixed(2)} BPI basket.
              The market clears; your wallet may not.
            </div>
          </div>
          {purchasingPowerRankLine && (
            <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">
              {purchasingPowerRankLine}
            </p>
          )}
        </div>
      )}

      {/* Where it ranks — neighbors on the board */}
      {rankLadder && (
        <RankLadderBlock
          ladder={rankLadder}
          cityName={city.name}
          historyLine={rankHistoryLine}
        />
      )}

      {/* Peer cities (closest BPI) */}
      {peerCities.length > 0 && (
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-4">
            <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-gray-400">
              Peer Prints
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {peerCities.map((peer) => (
              <Link
                key={peer.slug}
                href={`/cities/${peer.slug}`}
                className="bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter p-5 hover:border-ketchup/30 dark:hover:border-mustard/30 transition-all"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-sm text-gray-900 dark:text-white">
                      {peer.name}, {peer.state}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      Closest BPI on the tape
                    </p>
                  </div>
                  <span className="bpi-number text-xl font-bold text-ketchup dark:text-mustard shrink-0">
                    ${peer.bpi.toFixed(2)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
          <p className="mt-3 text-xs text-gray-400 dark:text-gray-500">
            Head-to-head:{" "}
            {peerCities.map((peer, i) => (
              <span key={peer.slug}>
                {i > 0 && " · "}
                <Link
                  href={`/?showdown=${encodeURIComponent(`${city.slug},${peer.slug}`)}#city-showdown`}
                  className="text-ketchup dark:text-mustard hover:underline"
                >
                  {city.name} vs {peer.name}
                </Link>
              </span>
            ))}
          </p>
        </div>
      )}

      <ShareStrip
        className="!mt-0 mb-8"
        shareUrl={cityShareUrl(city.slug)}
        caption={buildCityCaption({
          name: city.name,
          state: city.state,
          slug: city.slug,
          bpi,
          changePct: change,
          rank,
          totalCities,
          nationalAvg,
          // Ladder rank must be the rank this caption prints; otherwise the
          // prior print isn't comparable and the clause stays off.
          prevRank:
            rankLadder != null && rankLadder.rank === rank
              ? rankLadder.prevRank
              : null,
        })}
        label="Share this city"
      />

      {/* Methodology footnote */}
      <p className="mt-10 text-xs text-gray-400 dark:text-gray-500 leading-relaxed max-w-2xl">
        BPI is a weighted average of fast-food, casual, and premium burger
        prices sampled weekly. Not financial advice — just the tape.{" "}
        <Link
          href="/about"
          className="text-ketchup dark:text-mustard hover:underline"
        >
          Full methodology
        </Link>
        .
      </p>
    </div>
  );
}

import type { CityDashboardData } from "@/lib/types";
import Link from "next/link";
import { ShareStrip } from "./share-strip";
import { buildShowdownCaption, showdownShareUrl } from "@/lib/share";
import { isFreshShowdownWeek } from "@/lib/week";
import { ShowdownPicker } from "./showdown-picker";

interface CityShowdownProps {
  cities: CityDashboardData[];
  weekOf?: string;
  /** All tracked cities with a current print, for the matchup picker. */
  pickerCities?: { slug: string; name: string; state: string }[];
  /** True when the pair came from a shared link rather than the weekly rotation. */
  isCustom?: boolean;
  /**
   * Current and prior-print ranks from buildRankMovements on the full board.
   * Optional so a pair with no rank data keeps the original caption.
   */
  leftRank?: number | null;
  leftPrevRank?: number | null;
  rightRank?: number | null;
  rightPrevRank?: number | null;
}

function formatWeekLabel(weekOf: string): string {
  const d = new Date(`${weekOf}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return weekOf;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function showdownTagline(
  city1: CityDashboardData,
  city2: CityDashboardData
): string {
  const bpi1 = city1.currentSnapshot?.bpi_score ?? 0;
  const bpi2 = city2.currentSnapshot?.bpi_score ?? 0;
  const gap = Math.abs(bpi1 - bpi2);
  const gapText = `$${gap.toFixed(2)}`;

  if (gap < 0.01) {
    return `${city1.city.name} and ${city2.city.name} are locked at parity. Markets hate a draw.`;
  }

  const leader = bpi1 > bpi2 ? city1.city.name : city2.city.name;
  const underdog = bpi1 > bpi2 ? city2.city.name : city1.city.name;
  return `${leader} leads by ${gapText}. ${underdog} is the value trade this week.`;
}

export function CityShowdown({
  cities,
  weekOf,
  pickerCities,
  isCustom = false,
  leftRank = null,
  leftPrevRank = null,
  rightRank = null,
  rightPrevRank = null,
}: CityShowdownProps) {
  if (cities.length < 2) return null;

  const [city1, city2] = cities;
  const bpi1 = city1.currentSnapshot?.bpi_score ?? 0;
  const bpi2 = city2.currentSnapshot?.bpi_score ?? 0;

  const weekLabel = weekOf ? formatWeekLabel(weekOf) : null;
  const tagline = showdownTagline(city1, city2);
  const fresh = weekOf ? isFreshShowdownWeek(weekOf) : false;

  const shareUrl = showdownShareUrl(city1.city.slug, city2.city.slug);
  const caption = buildShowdownCaption({
    leftName: city1.city.name,
    leftBpi: bpi1,
    rightName: city2.city.name,
    rightBpi: bpi2,
    weekOf: weekOf || city1.currentSnapshot?.week_of || "",
    leftSlug: city1.city.slug,
    rightSlug: city2.city.slug,
    fresh,
    leftRank,
    leftPrevRank,
    rightRank,
    rightPrevRank,
  });

  return (
    <section id="city-showdown" className="desk matchup">
      {/* Section header */}
      <div className="match-heading">
        <p className="text-xs uppercase tracking-[0.3em] text-gray-400 dark:text-gray-500 mb-3 font-medium inline-flex items-center justify-center gap-2 flex-wrap">
          <span>
            {isCustom ? "Custom Showdown" : "Weekly Showdown"}
            {weekLabel ? ` · Week of ${weekLabel}` : ""}
          </span>
          {fresh ? (
            <span
              className="inline-flex items-center rounded-full bg-gradient-to-r from-ketchup to-ketchup-light dark:from-mustard dark:to-mustard-light px-2.5 py-0.5 text-[10px] font-bold tracking-[0.2em] text-white dark:text-grill shadow-sm shadow-ketchup/20 dark:shadow-mustard/20"
              title="This week's print just dropped"
            >
              FRESH PRINT
            </span>
          ) : null}
        </p>
        <h2 className="font-headline text-3xl md:text-5xl text-gray-900 dark:text-white">
          {city1.city.name}{" "}
          <span className="text-gray-300 dark:text-gray-600 mx-3">vs</span>{" "}
          {city2.city.name}
        </h2>
        <p className="mt-4 max-w-2xl text-sm md:text-base text-gray-500 dark:text-gray-400 leading-relaxed">
          {tagline}
        </p>
      </div>

      <div className="match-grid">
        {[city1,city2].map((entry,i)=>{
          const snap=entry.currentSnapshot;
          if(!snap) return <p key={entry.city.slug}>Awaiting {entry.city.name} prices.</p>;
          const url="/cities/"+entry.city.slug;
          return <article key={entry.city.slug}>
            <div className="kicker">{entry.city.name} · {snap.sample_size} listings</div>
            <Link href={url} className="match-price">${snap.bpi_score.toFixed(2)} ↗</Link>
            <div className="match-track"><i style={{width:snap.bpi_score/Math.max(bpi1,bpi2,1)*100+"%"}} /></div>
            <dl>
              <div><dt>Index rank</dt><dd>{(i?rightRank:leftRank)??"—"}</dd></div>
              <div><dt>Week of</dt><dd>{formatWeekLabel(snap.week_of.slice(0,10))}</dd></div>
              <div><dt>Index change</dt><dd>{snap.change_pct==null?"—":(snap.change_pct>0?"+":"")+snap.change_pct.toFixed(1)+"%"}</dd></div>
              <div><dt>{snap.cheapest_restaurant}</dt><dd>${snap.cheapest_price.toFixed(2)}</dd></div>
              <div><dt>{snap.most_expensive_restaurant}</dt><dd>${snap.most_expensive_price.toFixed(2)}</dd></div>
            </dl>
            <Link href={url+"#budget"}>What $10 buys in {entry.city.name} →</Link>
          </article>
        })}
      </div>
      {pickerCities && pickerCities.length >= 2 ? (
        <ShowdownPicker
          key={`${city1.city.slug},${city2.city.slug}`}
          cities={pickerCities}
          leftSlug={city1.city.slug}
          rightSlug={city2.city.slug}
          isCustom={isCustom}
        />
      ) : null}

      <ShareStrip
        shareUrl={shareUrl}
        caption={caption}
        label={
          fresh
            ? "Markets opened — share this week's print"
            : "Share this showdown"
        }
        emphasize={fresh}
      />
    </section>
  );
}

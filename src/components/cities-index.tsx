"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import type { CityDashboardData } from "@/lib/types";
import { vsNationalPct } from "@/lib/bpi";
import { isNewCity, trackedPrintCount } from "@/lib/city-tenure";
import { NewCityBadge } from "./new-city-badge";
import { NearMeButton, type NearMeResult } from "./near-me";
import { CityRequestForm } from "./city-request-form";

type SortMode = "pricey" | "cheap";

interface CitiesIndexProps {
  cities: CityDashboardData[];
  /** Current-week national BPI (avg across tracked cities). */
  nationalBpi?: number | null;
  /** SSR-parsed sort from ?sort= — used until searchParams hydrate. */
  initialSort?: SortMode;
}

function parseSort(raw: string | null | undefined): SortMode {
  return raw === "cheap" ? "cheap" : "pricey";
}

export function CitiesIndex({
  cities,
  nationalBpi = null,
  initialSort = "pricey",
}: CitiesIndexProps) {
  const [search, setSearch] = useState("");
  const [nearestInfo, setNearestInfo] = useState<NearMeResult | null>(null);
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  // URL is source of truth; fall back to SSR initialSort when param absent.
  const sortParam = searchParams.get("sort");
  const sort: SortMode =
    sortParam !== null ? parseSort(sortParam) : initialSort;

  function setSort(mode: SortMode) {
    const params = new URLSearchParams(searchParams.toString());
    if (mode === "pricey") {
      // Default: clean URL (no query). ?sort=pricey also accepted on load.
      params.delete("sort");
    } else {
      params.set("sort", "cheap");
    }
    const q = params.toString();
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
  }

  // Rank # is always priciest-first among cities with a print.
  const rankedByPrice = useMemo(() => {
    return [...cities].sort((a, b) => {
      const aScore = a.currentSnapshot?.bpi_score ?? null;
      const bScore = b.currentSnapshot?.bpi_score ?? null;
      if (aScore === null && bScore === null) return 0;
      if (aScore === null) return 1;
      if (bScore === null) return -1;
      return bScore - aScore;
    });
  }, [cities]);

  const ranked = useMemo(() => {
    return [...cities]
      .sort((a, b) => {
        const aScore = a.currentSnapshot?.bpi_score ?? null;
        const bScore = b.currentSnapshot?.bpi_score ?? null;
        if (aScore === null && bScore === null) return 0;
        if (aScore === null) return 1;
        if (bScore === null) return -1;
        return sort === "cheap" ? aScore - bScore : bScore - aScore;
      })
      .filter((c) =>
        `${c.city.name} ${c.city.state}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      );
  }, [cities, sort, search]);

  function handleNearMeFound(result: NearMeResult) {
    setNearestInfo(result);
    window.setTimeout(() => {
      router.push(`/cities/${result.slug}`);
    }, 900);
  }

  return (
    <section className="desk directory">
      <div className="directory-title">
        <h1 className="font-headline text-3xl md:text-5xl text-gray-900 dark:text-white mb-3">
          City directory
        </h1>
        <p className="text-gray-500 dark:text-gray-400 max-w-lg mx-auto mb-6">
          Compare burger prices across {cities.length} US cities. Click any city for a full price breakdown.
          Looking for historical movement?{" "}
          <Link href="/rankings" className="text-ketchup dark:text-mustard hover:underline">
            See weekly rankings
          </Link>
          .
        </p>
        <NearMeButton
          cities={cities.map((c) => c.city)}
          onFound={handleNearMeFound}
        />
        {nearestInfo && (
          <p className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-ketchup/10 dark:bg-mustard/10 text-sm font-medium text-ketchup dark:text-mustard">
            Closest: {nearestInfo.name} · {nearestInfo.distanceMiles} mi
          </p>
        )}
      </div>

      {/* Search + sort */}
      <div className="directory-controls">
        <input
          type="text"
          aria-label="Search by city or state" placeholder="Search by city or state"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full px-5 py-3 rounded-2xl border border-gray-200 dark:border-grill-lighter bg-white dark:bg-grill-light text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-ketchup/30 dark:focus:ring-mustard/30 text-sm"
        />
        <div
          className="flex items-center justify-center gap-1 p-1 rounded-2xl border border-gray-200 dark:border-grill-lighter bg-white dark:bg-grill-light"
          role="group"
          aria-label="Sort cities by BPI"
        >
          <button
            type="button"
            onClick={() => setSort("cheap")}
            aria-pressed={sort === "cheap"}
            className={`flex-1 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
              sort === "cheap"
                ? "bg-ketchup/10 dark:bg-mustard/10 text-ketchup dark:text-mustard"
                : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
            }`}
          >
            Cheapest first
          </button>
          <button
            type="button"
            onClick={() => setSort("pricey")}
            aria-pressed={sort === "pricey"}
            className={`flex-1 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
              sort === "pricey"
                ? "bg-ketchup/10 dark:bg-mustard/10 text-ketchup dark:text-mustard"
                : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
            }`}
          >
            Priciest first
          </button>
        </div>
      </div>

      {/* Grid */}
      {ranked.length === 0 ? (
        <p className="text-center text-gray-400 py-12">No cities found</p>
      ) : (
        <div className="city-ledger">
          <div className="legend"><span>Rank</span><span>Market</span><span>Index</span><span>Change</span><span>vs. US</span></div>
          {ranked.map(item=>{
            const snap=item.currentSnapshot;
            const rank=rankedByPrice.indexOf(item)+1;
            const spread=vsNationalPct(snap?.bpi_score??null,nationalBpi);
            const signed=(n:number|null)=>n==null?"—":(n>0?"+":"")+n.toFixed(1)+"%";
            return <Link key={item.city.slug} href={"/cities/"+item.city.slug}>
              <span>{snap?String(rank).padStart(2,"0"):"—"}</span>
              <span><strong>{item.city.name}</strong> <small>{item.city.state}</small>
                {isNewCity(trackedPrintCount(item.history)) && <NewCityBadge/>}
              </span>
              <b>{snap?"$"+snap.bpi_score.toFixed(2):"—"}</b>
              <span className={(snap?.change_pct??0)>0?"rise":(snap?.change_pct??0)<0?"fall":""}>{signed(snap?.change_pct??null)}</span>
              <span>{signed(spread)}</span>
            </Link>
          })}
        </div>

      )}

      {/* Request a City */}
      <div className="mt-16">
        <CityRequestForm />
      </div>
    </section>
  );
}

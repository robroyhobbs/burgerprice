"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useTheme } from "./theme-provider";
import type { CityDashboardData } from "@/lib/types";
import { headerCoverage } from "@/lib/header-coverage";

export function Header({ cities }: { cities: CityDashboardData[] }) {
  const route=usePathname();
  const { theme, toggleTheme } = useTheme();
  const { latestWeek, printed } = headerCoverage(cities);
  const quotes = printed.filter(c => c.currentSnapshot).sort((a,b) =>
    b.currentSnapshot!.bpi_score - a.currentSnapshot!.bpi_score);
  return <header className="edition">
    <div className="mast">
      <Link href="/" className="wordmark">
        <svg viewBox="0 0 60 50" aria-hidden fill="currentColor">
          <path d="M2 20Q4 1 30 1T58 20ZM1 24H59V31H1ZM3 35H57Q57 48 46 48H14Q3 48 3 35"/>
        </svg>Burger Price Index
      </Link>
      <div className="stamp">{latestWeek && new Date(latestWeek.slice(0,10)+"T12:00:00Z").toLocaleDateString("en-US",{timeZone:"UTC",weekday:"long",month:"long",day:"numeric",year:"numeric"})} · US Edition</div>
    </div>
    <nav aria-label="Main">
      <Link aria-current={route==="/"?"page":undefined} href="/">Overview</Link><Link aria-current={route.split("/")[1]==="cities"?"page":undefined} href="/cities">Cities</Link>
      <Link aria-current={route.split("/")[1]==="rankings"?"page":undefined} href="/rankings">Rankings</Link><Link aria-current={route.split("/")[1]==="prices"?"page":undefined} href="/prices">Chains</Link>
      <Link href="/#city-showdown">City showdown</Link><Link aria-current={["/monthly","/history","/press","/widgets"].includes(route)? "page":undefined} href="/press">Research</Link><Link aria-current={route.split("/")[1]==="about"?"page":undefined} href="/about">Methodology</Link>
      <Link aria-current={route.split("/")[1]==="newsletter"?"page":undefined} href="/newsletter">BPI Weekly ↗</Link>
      <button onClick={toggleTheme} aria-label="Toggle dark mode">{theme==="light"?"◐":"◑"}</button>
    </nav>
    {quotes.length>0 && <div className="tape">{quotes.slice(0,6).map(c=>
      <Link key={c.city.slug} href={"/cities/"+c.city.slug}>{c.city.name} <b>${c.currentSnapshot!.bpi_score.toFixed(2)}</b></Link>)}</div>}
  </header>;
}

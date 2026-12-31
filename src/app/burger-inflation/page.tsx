import Link from "next/link";
import type { Metadata } from "next";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { getAllCities } from "@/lib/data";
import { headerCities } from "@/lib/header-cities";
import { affordability } from "@/lib/affordability";
import { getCurrentWeekOf } from "@/lib/week";
import { formatChange, formatWeek, money } from "@/lib/chain-prices";

export const dynamic="force-dynamic";
const title="US Burger Inflation & Affordability | Weekly Price Report";
const description="Compare weekly burger price changes, $10 options and the minutes of work needed to buy a burger across US cities.";
export const metadata: Metadata={title,description,alternates:{canonical:"/burger-inflation"},
  openGraph:{title,description,url:"/burger-inflation"},twitter:{title,description}};

export default async function Report(){
  const cities=await getAllCities();
  const week=getCurrentWeekOf();
  const r=affordability(cities,week);
  if(!r)throw new Error("No complete affordability report available");
  const highest=r.rows[r.rows.length-1].minutes;
  return <><Header cities={headerCities(cities)}/>
    <main id="main-content" tabIndex={-1} className="affordability">
      <div className="kicker">BPI Research · Week of {formatWeek(r.week)} · {r.rows.length} US cities</div>
      <h1>Burger inflation and affordability</h1>
      {r.week!==week && <p>Showing the last complete week while this week’s prices come in.</p>}
      <div className="aff-lead">
        <section><h2>Weekly index</h2><strong>{money(r.index)}</strong><p>{r.lead}</p></section>
        <section><h2>The $10 lunch</h2><strong>{Math.round(100*r.budget/r.total)}%</strong><p>{r.lunch} Fries remain outside our mandate.</p></section>
        <section><h2>Purchasing power</h2><strong>{r.rows[0].minutes}–{highest} min</strong><p>{r.power}</p></section>
      </div>
      {r.contrast && <p className="aff-note">{r.contrast}</p>}
      <p>Most prices are estimates. A change in the mix of restaurants can move the index even if individual menu prices stay flat. <Link href="/about#same-store">How we compare weeks</Link></p>
      <h2>How long does it take to earn a burger?</h2>
      <p>Each bar shows the minutes of gross pay needed to cover the city’s weighted burger price. Choose a city to see its $10 options.</p>
      <table><caption className="sr-only">Cities ordered by minutes of work, shortest first</caption>
        <thead><tr><th scope="col">City</th><th scope="col">Index</th><th scope="col">Week</th><th scope="col">≤ $10</th><th scope="col">Minutes</th></tr></thead>
        <tbody>{r.rows.map(row=><tr key={row.slug}>
          <th scope="row"><Link href={"/cities/"+row.slug+"?budget=10#budget"}>{row.name}</Link></th>
          <td>{money(row.index)}</td><td>{row.change===null?"—":formatChange(row.change)}</td>
          <td>{row.budget}/{row.count}</td><td><span><i aria-hidden style={{width:100*row.minutes/highest+"%"}}/>{row.minutes}</span></td>
        </tr>)}</tbody>
      </table>
      <h2>Reading the numbers</h2>
      <p>Minutes equal the city index divided by the hourly minimum wage in <Link href="/rankings">BPI’s wage table</Link>, multiplied by 60 and rounded. Rates are benchmarks. Actual earnings vary by job and employer.</p>
      <p>The weekly change compares consecutive Mondays. A dash means there’s no prior score. The $10 column counts eligible listings at or below $10 out of the city sample after excluding venues under review. Published index levels retain the original sample.</p>
      <p>{r.checked} of {r.total} eligible prices have a recorded menu check for this week. <Link href="/about#data-sources">Sources and methodology</Link></p>
      <div className="weekly-downloads"><Link href="/monthly">Monthly Burger CPI →</Link><Link href="/newsletter">Read BPI Weekly →</Link><Link href="/prices">Compare chains →</Link><a href="/data/bpi.csv">Price history (CSV)</a></div>
    </main><Footer/></>;
}

import Link from "next/link";
import {type Release} from "@/lib/monthly";
import {dollars,pct,weekLabel} from "@/lib/research";
import {ResearchCopy} from "./research-copy";
import {getSiteBaseUrl} from "@/lib/json-ld";

export function MonthlyReport({issue,all}:{issue:Release;all:Release[]}){
  const high=issue.rows[0],low=issue.rows[issue.rows.length-1];
  const movers=issue.rows.filter(r=>r.change!=null).sort((a,b)=>Math.abs(b.change!)-Math.abs(a.change!));
  const url=getSiteBaseUrl()+"/monthly/"+issue.month;
  const up=movers.filter(m=>m.change!>0).length,down=movers.filter(m=>m.change!<0).length;
  return <>
    <div className="kicker">Burger Price Index · {issue.provisional?"Provisional · Month in progress":"Monthly release"}</div>
    <h1>Burger CPI · {issue.name}</h1>
    <p>Our monthly burger price measure follows the same ten US cities. It is independent of the official Consumer Price Index.</p>
    <div className="research-panel">
      <div className="research-quotes"><div>Estimated index<strong>{dollars(issue.price)}</strong></div>
        <div>Monthly change<strong>{pct(issue.change)}</strong></div>
        <div>Mondays covered<strong>{issue.dates.length}/{issue.calendar.length}</strong></div></div>
      <p>{issue.summary}</p>
      {issue.dates.length<issue.calendar.length&&<p>Partial coverage. Missing weeks can affect comparisons.</p>}
      <ResearchCopy key={issue.month} label="Copy release summary" event="monthly_copy" text={issue.headline+"\n"+issue.summary+"\n"+url}/>
    </div>
    <h2>Across the ten cities</h2>
    <p>{high.name} averaged {dollars(high.price)}, {dollars(high.price-low.price)} above {low.name} at {dollars(low.price)}.
    {movers.length>0 && <> {up} cities rose and {down} fell{up+down<movers.length?" with "+(movers.length-up-down)+" unchanged":""}.
    {movers[0].change!==0 && <> {movers[0].name} had the largest percentage move at {pct(movers[0].change)}.</>}</>}</p>
    <table><thead><tr><th scope="col">Market</th><th scope="col">Average</th><th scope="col">Monthly change</th></tr></thead>
      <tbody>{issue.rows.map(r=><tr key={r.slug}><th scope="row"><Link href={"/cities/"+r.slug}>{r.name}</Link></th>
        <td><span className="month-bar"><i aria-hidden style={{width:100*r.price/high.price+"%"}}/>{dollars(r.price)}</span></td><td>{pct(r.change)}</td></tr>)}</tbody></table>
    <h2>How to read this release</h2>
    <p>We average each city’s weekly weighted score across Mondays when all ten cities reported. Each city and week counts equally. At least two complete Mondays are required. The monthly change compares rounded levels in adjacent calendar months. A dash means the previous month is unavailable.</p>
    <p>Included weeks began {issue.dates.map(weekLabel).join(" · ")}. Most prices are estimates. The restaurant mix can change, and the weekly national index covers more cities. Corrections to the underlying data flow through to this series.</p>
    <div className="research-links"><a href="/data/bpi.csv">Download weekly observations · CSV ↓</a><Link href="/about#methodology">Index methodology →</Link><Link href="/history">Compare city histories →</Link></div>
    <h2>Monthly releases</h2>
    <div className="research-links">{all.map(r=><Link key={r.month} href={"/monthly/"+r.month} aria-current={issue.month===r.month?"page":undefined}>{r.headline}</Link>)}
    <a href="/monthly/feed.xml">RSS · Closed months only</a></div>
  </>;
}

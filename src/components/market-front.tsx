"use client";

import Link from "next/link";
import { useState } from "react";
import type { Board } from "@/lib/market-board";
import { trackEvent } from "@/lib/analytics";

const dollars=(n:number|null)=>n==null?"—":"$"+n.toFixed(2);
export function MarketFront({board,index,expected}:{board:Board,index:number,expected:number}){
  const {rows,stats}=board;
  const [selection,select]=useState("");
  const [expanded,expand]=useState(false);
  const [budget,setBudget]=useState(10);
  const [order,sort]=useState("index");
  const picked=rows.find(r=>r.slug===selection);
  const below=(r:Board["rows"][number])=>r.available.filter(v=>v<=budget).length;
  const sorted=[...rows].sort((a,b)=>order==="budget"?below(b)-below(a):order==="low"?a.price-b.price:b.price-a.price);
  if(!rows.length) return null;
  const high=rows[0],low=rows[rows.length-1];
  const cityUrl=(slug:string)=>"/cities/"+slug;
  return <section className="edition front">
    <div className="front-grid">
      <div>
        <div className="stamp accent">Weekly benchmark · {rows.length} US cities {rows.length<expected && "· Partial release"}</div>
        <h1>How much does a burger cost in the US?</h1>
        <div className="quote"><strong>{dollars(stats?.mean ?? index)}</strong>
          <div><b>{stats?"Average estimated burger price":"Weighted city estimate"}</b>
            <p>{stats?stats.count+" listings · Median "+dollars(stats.median):"20% fast food · 40% casual · 40% premium"}</p>
            <Link href="/about#methodology">How we calculate it →</Link></div>
        </div>
        {stats && <details><summary>Weighted Burger Price Index · {dollars(index)}</summary>
          <p>The average counts each listing equally. The index gives fast food 20%, casual 40% and premium 40%, then weights each city equally.</p></details>}
        <div className="picker">
          <select aria-label="Find your city" value={selection} onChange={e=>{select(e.target.value);trackEvent("city_select",{city:e.target.value})}}>
            <option value="">Find your city</option>
            {[...rows].sort((a,b)=>a.name.localeCompare(b.name)).map(r=><option key={r.slug} value={r.slug}>{r.name}</option>)}
          </select>
          <Link className="action" onClick={()=>trackEvent("city_open",{city:selection||"all"})} href={picked?cityUrl(picked.slug)+"#budget":"#markets"}>{picked?"See "+picked.name+" prices":"See city prices"} →</Link>
        </div>
        {stats && <p>{stats.affordable} of {rows.reduce((n,r)=>n+r.available.length,0)} eligible listings at $10 or less. {rows.reduce((n,r)=>n+r.checked,0)} of {stats.count} listings have a recorded menu check for this release. <Link className="underline" href="/about#data-sources">Sources</Link></p>}
        <div className="rank-bars" aria-label="Cities ranked by index">
          {rows.map((r,i)=><Link key={r.slug} data-extra={i>=5&&!expanded&&picked!==r} href={cityUrl(r.slug)}>
            <span>{r.name}</span><span className="rail"><i style={{width:r.price/high.price*100+"%"}}/><em style={{left:index/high.price*100+"%"}}/></span>
            <b>{dollars(r.price)}</b></Link>)}
        </div>
        {rows.length>5 && <button className="expand" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?"Show top five":"Show all "+rows.length+" cities"} {expanded?"−":"+"}</button>}
        <p className="key">┊ US benchmark {dollars(index)} · {rows.filter(r=>r.price<index).length} cities below it</p>
      </div>
      <aside><div className="stamp accent">The Monday Brief</div>
        <div className="engraving" aria-hidden />
        <h2>{rows.length>1?<>The {dollars(high.price-low.price)} gap between {high.name} and {low.name}.</>:"The week in burgers."}</h2>
        {rows.some(r=>r.flagged) && <p className="review-note">Data note · Published totals include listings under review in {rows.filter(r=>r.flagged).length} cities. <Link href="/about#corrections">Read the corrections</Link></p>}
        <p>{high.name} leads the sample at {dollars(high.price)}. {rows.length>1 && <>{low.name} comes in at {dollars(low.price)}. That’s the spread before fries.</>}</p>
        <Link href={rows.length>1?"/?showdown="+high.slug+","+low.slug+"#city-showdown":cityUrl(high.slug)} onClick={()=>trackEvent("compare_start",{source:"brief"})}>Explore the prices →</Link>
        <p><Link href="/burger-inflation" onClick={()=>trackEvent("report_open",{source:"monday_brief"})}>Read the weekly affordability report →</Link></p>
      </aside>
    </div>
    <section id="markets"><div className="controls"><h2>City markets</h2>
      <label>Budget <select value={budget} onChange={e=>{setBudget(+e.target.value);trackEvent("budget_used",{budget:+e.target.value})}}>{[7,10,15,20,25].map(n=><option key={n} value={n}>${n}</option>)}</select></label>
      <select aria-label="Sort cities" value={order} onChange={e=>sort(e.target.value)}><option value="index">Highest index</option><option value="low">Lowest index</option><option value="budget">Most within budget</option></select></div>
      <table><thead><tr><th>City</th><th>Index</th><th>Big Mac</th><th className="wide">ShackBurger</th><th>≤ ${budget}</th></tr></thead>
        <tbody>{sorted.map(r=><tr key={r.slug}><th><Link href={cityUrl(r.slug)}>{r.name}</Link></th><td><b>{dollars(r.price)}</b></td>
          <td>{dollars(r.chains[0])}</td><td className="wide">{dollars(r.chains[1])}</td>
          <td>{r.complete?<Link onClick={()=>trackEvent("budget_open",{city:r.slug,budget})} prefetch={false} href={cityUrl(r.slug)+"?budget="+budget+"#budget"}>{below(r)} / {r.available.length} →</Link>:"—"}</td></tr>)}</tbody></table>
    </section>
  </section>;
}

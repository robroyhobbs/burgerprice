"use client";

import Link from "next/link";
import { useState } from "react";
import { trackEvent } from "@/lib/analytics";
import type { chainPairs } from "@/lib/chain-prices";

const usd = (value:number) => "$" + value.toFixed(2);
const signed = (cents:number) => (cents < 0 ? "−" : cents > 0 ? "+" : "") + usd(Math.abs(cents)/100);

export function ChainComparison({rows,week}:{rows:ReturnType<typeof chainPairs>;week:string}) {
  const [city,setCity] = useState("");
  const [order,setOrder] = useState("gap");
  const [feedback,setFeedback] = useState("");
  if (!rows.length) return null;
  const visible = rows.filter(r=>!city || r.slug===city);
  if (order==="mac") visible.sort((a,b)=>a.mac-b.mac);
  if (order==="shack") visible.sort((a,b)=>a.shack-b.shack);
  const alphabetic = [...rows].sort((a,b)=>a.name.localeCompare(b.name));
  const avg = Math.round(visible.reduce((sum,r)=>sum+r.gap,0)/visible.length);
  const max = Math.max(1,...rows.map(r=>Math.abs(r.gap)));
  const label = city ? visible[0].name : rows.length+" cities";
  async function copy() {
    const link = location.origin+"/prices#"+(city?"pair-"+city:"compare");
    const caption = "Big Mac vs. ShackBurger · "+label+" · Week of "+week+" · Estimated ShackBurger difference "+signed(avg)+" "+link;
    try {
      await navigator.clipboard.writeText(caption);
      setFeedback("Copied");
      trackEvent("chain_compare_copy",{city:city||"all"});
    } catch {
      setFeedback(caption);
    }
  }
  return <section id="compare" className="pair-board">
    <h2 className="font-headline text-3xl pt-5">Big Mac vs. ShackBurger</h2>
    <div className="pair-lead">
      <div><div className="pair-tag">ShackBurger minus Big Mac · {label}</div>
        <strong>{signed(avg)}</strong>
        <p>{city?"Estimated price difference":"Average estimated difference across matched cities"} · {week}</p>
      </div>
      <div className="pair-actions">
        <label>Market<select value={city} onChange={e=>{
          setCity(e.target.value);setFeedback("");
          trackEvent("chain_compare_market",{city:e.target.value||"all"});
        }}><option value="">All cities</option>{alphabetic.map(r=><option key={r.slug} value={r.slug}>{r.name}</option>)}</select></label>
        <label>Sort by<select value={order} onChange={e=>setOrder(e.target.value)}>
          <option value="gap">Difference ↓</option><option value="mac">Big Mac ↑</option><option value="shack">ShackBurger ↑</option>
        </select></label>
        <button onClick={copy}>Copy comparison</button>
        <span role="status">{feedback}</span>
      </div>
    </div>
    <table>
      <caption className="sr-only">Estimated burger prices in US dollars. Difference is ShackBurger minus Big Mac.</caption>
      <thead><tr><th scope="col">City</th><th scope="col"><Link href="/prices/big-mac">Big Mac</Link></th><th scope="col"><Link href="/prices/shackburger">ShackBurger</Link></th><th scope="col">Gap</th></tr></thead>
      <tbody>{visible.map(r=><tr key={r.slug} id={"pair-"+r.slug}>
        <th scope="row"><Link href={"/cities/"+r.slug+"#menu"}>{r.name}</Link></th>
        <td>{usd(r.mac)}</td><td>{usd(r.shack)}</td>
        <td><span>{signed(r.gap)}</span><i aria-hidden="true" style={{width:Math.abs(r.gap)/max*100+"%"}} /></td>
      </tr>)}</tbody>
    </table>
    <p>Only cities with both estimates in the same week qualify. Select a city name to see its full menu sample. <Link href="/about#data-sources">How prices are collected ↗</Link></p>
  </section>;
}

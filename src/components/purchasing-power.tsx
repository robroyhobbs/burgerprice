import Link from "next/link";
import type { PurchasingPowerEntry } from "@/lib/types";
import { compareByBurgersPerHour } from "@/lib/purchasing-power-rank";

export function PurchasingPower({data}:{data:PurchasingPowerEntry[]}) {
  if (!data.length) return null;
  const metric = (r:PurchasingPowerEntry)=>({burgersPerHour:r.burgers_per_hour,name:r.city,slug:r.slug});
  const ranked=[...data].sort((a,b)=>compareByBurgersPerHour(metric(a),metric(b)));
  const max=Math.max(1,ranked[0].burgers_per_hour);
  return <section className="desk power">
    <p className="kicker">Purchasing power</p>
    <h2>What an hour of work buys</h2>
    <p className="dek">Burgers per hour at the local minimum wage, before taxes. A longer bar means your paycheck goes further.</p>
    <div className="power-list">{ranked.map((r,i)=>
      <Link key={r.slug} href={"/cities/"+r.slug}>
        <span>{String(i+1).padStart(2,"0")}</span>
        <strong>{r.city}</strong>
        <span className="wage">${r.min_wage.toFixed(2)}/hr</span>
        <i aria-hidden><i style={{width:Math.max(0,r.burgers_per_hour/max*100)+"%"}}/></i>
        <b>{r.burgers_per_hour.toFixed(2)}</b>
      </Link>
    )}</div>
  </section>;
}

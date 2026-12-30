import { closure, evidenceStatus } from "./quality";
import { CHAINS, chainPriceInWeek } from "./chain-items";
import { headerCoverage } from "./header-coverage";
import type { CityDashboardData } from "./types";

export function marketBoard(cities: CityDashboardData[]) {
  const { printed } = headerCoverage(cities);
  const rows = printed.flatMap(({city,currentSnapshot:s}) => {
    if (!s || !(s.bpi_score>0)) return [];
    const prices = (s.raw_prices ?? []).filter(p=>Number.isFinite(p.price) && p.price>0);
    return [{flagged:prices.some(p=>closure(city.slug,p.restaurant)),checked:prices.filter(p=>evidenceStatus(p)==="Menu checked").length,available:prices.filter(p=>!closure(city.slug,p.restaurant)).map(p=>p.price),slug:city.slug, name:city.name, price:s.bpi_score,
      chains:CHAINS.map(chain=>chainPriceInWeek(prices,chain)),
      amounts:prices.map(p=>p.price), complete:prices.length===s.sample_size && prices.length>0}];
  }).sort((a,b)=>b.price-a.price);
  const amounts = rows.flatMap(r=>r.amounts).sort((a,b)=>a-b);
  const n=amounts.length;
  const stats = n && rows.every(r=>r.complete) ? {
    mean: amounts.reduce((s,v)=>s+Math.round(v*100),0)/100/n,
    median:(amounts[Math.floor((n-1)/2)]+amounts[Math.floor(n/2)])/2,
    count:n, affordable:rows.flatMap(r=>r.available).filter(v=>v<=10).length
  } : null;
  return {rows,stats};
}

export type Board = ReturnType<typeof marketBoard>;

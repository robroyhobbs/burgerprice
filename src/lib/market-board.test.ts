import assert from "node:assert/strict";
import { test } from "node:test";
import { marketBoard } from "./market-board.ts";
import type { CityDashboardData } from "./types";

function fixture(slug:string, week:string, amounts:number[], size=amounts.length) {
  return {city:{slug,name:slug},currentSnapshot:{
    bpi_score:15,week_of:week,sample_size:size,
    raw_prices:amounts.map(price=>({restaurant:"Test diner",burger:"Burger",price}))
  }} as CityDashboardData;
}
test("menu statistics exclude cities that have not printed this week",()=>{
  const {rows,stats}=marketBoard([fixture("a","2026-12-28",[5,10,12,25]),fixture("b","2026-12-21",[9])]);
  assert.equal(rows.length,1);
  assert.deepEqual(stats,{mean:13,median:11,count:4,affordable:2});
});
test("missing menu rows suppress the sample average",()=>{
  assert.equal(marketBoard([fixture("a","2026-12-28",[7],2)]).stats,null);
  assert.equal(marketBoard([]).stats,null);
});

import { affordability, reportDrafts } from "./affordability.ts";
import { CITY_ROSTER } from "./city-roster.ts";

test("the report waits for full coverage, skips calendar gaps and respects the budget boundary",()=>{
  const week="2026-12-28";
  const cities=CITY_ROSTER.map(({slug},i)=>{
    const city=fixture(slug,week,[9,10,11]);
    const snap=city.currentSnapshot!;
    city.history=[{...snap,week_of:"2026-12-14",bpi_score:10},snap];
    if(i===0)city.history.push({...snap,week_of:"2027-01-04",bpi_score:50});
    return city;
  });
  const r=affordability(cities,"2027-01-04")!;
  assert.equal(r.week,week);
  assert.equal(r.index,15);
  assert.equal(r.change,null);
  assert.equal(r.budget,40);
  assert.equal(r.total,60);
  assert.match(reportDrafts(r),/burger_report_20261228/);
  assert.equal(affordability(cities.slice(1),week),null);
  cities.forEach(c=>c.history[0].week_of="2026-12-21");
  assert.equal(affordability(cities,week)?.change,50);
});

test("budget recommendations exclude flagged venues while preserving the published sample",()=>{
  const city=fixture("new-york-ny","2026-12-28",[5,7,15]);
  city.currentSnapshot!.raw_prices[0].restaurant="The Spotted Pig";
  const {stats}=marketBoard([city]);
  assert.equal(stats?.count,3);
  assert.equal(stats?.affordable,1);
});

import {markets,comparison,widgetQuote,founding} from "./research.ts";
import {monthly} from "./monthly.ts";
test("widget and chart never bridge a missing Monday",()=>{
  const data=markets(CITY_ROSTER.map(({slug},i)=>{
    const c=fixture(slug,"2026-12-28",[10]);
    c.history=[{...c.currentSnapshot!,week_of:"2026-12-14"},c.currentSnapshot!];
    if(i===0)c.history.push({...c.currentSnapshot!,week_of:"2027-01-04"});
    return c;
  }));
  assert.equal(widgetQuote(data,"us")?.week,"2026-12-28");
  assert.equal(widgetQuote(data,"us")?.change,null);
  assert.equal(widgetQuote(data,"unknown"),null);
  const a=data.find(d=>d.prices.size===3)!;
  const b=data.find(d=>d.prices.size===2)!;
  assert.deepEqual(comparison(a,b,4).map(r=>r.gap),[0,null,0,null]);
});
test("monthly series requires two complete weeks and a preceding calendar month to compare",()=>{
  const panel=founding.map(slug=>({slug,name:slug,prices:new Map([
    ["2026-10-05",10],["2026-10-12",10],["2026-11-02",11],["2026-11-09",11],["2026-11-16",50],
    ["2026-12-07",12],["2026-12-21",12]])}));
  panel[0].prices.delete("2026-11-16");
  const releases=monthly(panel,"2026-12-30");
  assert.equal(releases[0].provisional,true);
  assert.equal(releases[1].price,11);
  assert.equal(releases[1].change,10);
  assert.equal(releases[1].calendar.length,5);
  assert.equal(monthly(panel,"2027-01-01")[0].provisional,false);
  panel[0].prices.delete("2026-11-02");
  assert.equal(monthly(panel,"2026-12-30")[0].change,null);
  assert.equal(monthly(panel.slice(1),"2026-12-30").length,0);
});

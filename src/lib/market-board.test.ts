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

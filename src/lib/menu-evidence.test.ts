import test from "node:test";
import assert from "node:assert/strict";
import {panel} from "./menu-panel.ts";
import {menuSources,extractPrice,assemblePanel} from "./menu-evidence.ts";
import {CITY_ROSTER} from "./city-roster.ts";
import {closure,editionTitle} from "./quality.ts";
import {buildSameStoreCheck} from "./same-store.ts";
import {calculateBpi,weeklyChanges} from "./bpi.ts";

const cases=[
  ["Raoul’s Burger au Poivre with St André cheese, cornichon and pommes frites * , 32 dollars Steak au Poivre",32],
  ["10.25 HICKORYBURGER Our Original—1945. Served with our own sauce, mayonnaise, pickles, lettuce. 10.25 With melted",10.25],
  ["Boucherie Burger apple dijon jam, crispy culatello, brie, arugula, brioche bun, frites $ 22 Entrees",22],
  ["Deluxe $6.45 · Two 1/8‑lb patties, melted cheese, lettuce, chopped pickle, mayonnaise. Special",6.45],
  ["Marlowe BURGER caramelized onions, cheddar, bacon, horseradish aioli & fries $ 27 Burger & BORDEAUX",27],
  ["Black Label Burger* $38 prime dry-aged",38],
  ["The Tavern Burger* Duck Fat Potato Chips, Smoked Onion Aioli $ 36 Other",36],
  ["The Loyalist OG Cheeseburger $ 28 Pickled",28],
  ["RC Ranch&#8217; Wagyu Beef Burger 25 Dean",25],
  ["Western Burger our signature blend, Veldhuizen Redneck Cheddar, crispy bourbon onions, pickles, BBQ sauce, BBQ ranch mayo, toasted sesame bun 18.95 Texas Plates",18.95]
] as const;
test("all menu parsers require one unambiguous contextual price",()=>{
  menuSources.forEach((s,i)=>{
    const [sample,price]=cases[i];
    assert.equal(extractPrice(s,sample),price);
    assert.equal(extractPrice(s,sample+" "+sample),"repeated" in s?price:null);
    if ("repeated" in s) assert.equal(extractPrice(s,sample+" "+sample.replace("22","24")),null);
    assert.equal(extractPrice(s,"<script>"+sample+"</script>"),null);
    assert.equal(extractPrice(s,"House special $15"),null);
  });
});
const predictions=(slug:string)=>panel[slug].map((_,id)=>({id,price:9,source:"official-menu",website:"https://example.com"}));
const evidence=new Map(menuSources.map(s=>[s.venue,{price:25,url:s.url,observed:"2026-12-29T00:00:00Z"}]));
test("20 complete panels, 225 unique items, no blocked restaurants or invented sources",()=>{
  assert.equal(Object.values(panel).flat().length,225);
  assert.equal(CITY_ROSTER.length,20);
  for (const {slug} of CITY_ROSTER){
    const rows=assemblePanel(slug,predictions(slug),evidence);
    assert.equal(new Set(rows.map(r=>r.restaurant)).size,rows.length);
    assert.ok(calculateBpi(rows)>0);
    for (const row of rows){
      assert.equal(closure(slug,row.restaurant),undefined);
      if(row.source==="model-estimate")assert.equal(row.website,null);
      else assert.equal(row.price,25);
    }
  }
});
test("a missing official price never falls back to a guess",()=>{
  const rows=assemblePanel("new-york-ny",predictions("new-york-ny"),new Map([...evidence].filter(([name])=>name!=='Gramercy Tavern')));
  assert.equal(rows.some(r=>r.restaurant==="Gramercy Tavern"),false);
  assert.throws(()=>assemblePanel("dallas-tx",predictions("dallas-tx"),new Map()),/held/);
});
test("reject duplicates, unknown identifiers, short baskets and bad prices",()=>{
  const r=predictions("austin-tx");
  for(const input of [[...r,r[0]], [...r,{id:1000,price:5}],r.slice(0,6),r.map(p=>({...p,price:999}))])
    assert.throws(()=>assemblePanel("austin-tx",input,evidence));
});
test("matched series breaks on new items, tiers, or provenance",()=>{
  const row=assemblePanel("chicago-il",predictions("chicago-il"),evidence)[0];
  for (const change of [{burger:"Combo"},{category:"other"},{source:"menu"}])
    assert.equal(buildSameStoreCheck([row],[{...row,...change}])?.rows.length,0);
  assert.equal(buildSameStoreCheck([row],[row])?.avgChangePct,0);
});
test("headline uses calculated values",()=>{
  assert.equal(editionTitle(14.939,4.402),"Burger Price Index at $14.94 (+4.4%)");
  assert.equal(editionTitle(14.939,null),"Burger Price Index at $14.94");
});

test("published levels determine weekly moves without bridging gaps or mutating history",()=>{
  const history=["2026-01-05","2026-01-12","2026-01-19","2026-02-02"].map((week_of,i)=>({
    week_of,bpi_score:[10,9,9.9,12][i],change_pct:i===2?null:2
  }));
  assert.deepEqual(weeklyChanges(history).map(r=>r.change_pct),[null,-10,10,null]);
  assert.equal(history[1].change_pct,2);
});

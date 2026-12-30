import type {RawPrice} from "./types";
import {panel} from "./menu-panel";
import {closure} from "./quality";

// Only these editorially selected pages can be fetched. Never follow model URLs.
// Require the specific item and its menu context, not merely the nearest number.
export const menuSources = [
  {slug:"new-york-ny",venue:"Raoul's",url:"https://raouls.com/menu",pattern:/Raoul’s Burger au Poivre with St André cheese, cornichon and pommes frites \* , (\d+(?:\.\d{2})?) dollars Steak au Poivre/gi},
  {slug:"los-angeles-ca",venue:"The Apple Pan",url:"https://theapplepan.com/menu/",pattern:/(\d+\.\d{2}) HICKORYBURGER Our Original—1945\. Served with our own sauce, mayonnaise, pickles, lettuce\. \1 With melted/gi},
  {slug:"philadelphia-pa",venue:"Royal Boucherie",url:"https://www.royalboucherie.com/menus/",pattern:/Boucherie Burger apple dijon jam, crispy culatello, brie, arugula, brioche bun, frites \$ (\d+(?:\.\d{2})?)\s/gi, repeated:true},
  {slug:"seattle-wa",venue:"Dick's Drive-In",url:"https://ddir.com/menu",pattern:/Deluxe \$(\d+\.\d{2}) · Two 1\/8[‑-]lb patties, melted cheese, lettuce, chopped pickle, mayonnaise\. Special/gi},
  {slug:"san-francisco-ca",venue:"Marlowe",url:"https://www.marlowesf.com/menu/dinner/",pattern:/Marlowe BURGER caramelized onions, cheddar, bacon, horseradish aioli & fries \$\s*(\d+(?:\.\d{2})?) Burger & BORDEAUX/gi},
  {slug:"new-york-ny",venue:"Minetta Tavern",url:"https://minettatavernny.com/menus/supper",pattern:/Black Label Burger\*?\s*\$\s*(\d+(?:\.\d{2})?)\s+prime dry-aged/gi},
  {slug:"new-york-ny",venue:"Gramercy Tavern",url:"https://www.gramercytavern.com/gramercy-tavern-menu/",pattern:/The Tavern Burger\*? Duck Fat Potato Chips, Smoked Onion Aioli \$\s*(\d+(?:\.\d{2})?)\s/gi},
  {slug:"chicago-il",venue:"The Loyalist",url:"https://www.theloyalistchicago.com/menus/",pattern:/The Loyalist OG Cheeseburger \$\s*(\d+(?:\.\d{2})?)\s+Pickled/gi},
  {slug:"dallas-tx",venue:"Fearing's",url:"https://www.fearingsrestaurant.com/our-menus",pattern:/RC Ranch(?:&#8217;|’|') Wagyu Beef Burger (\d+(?:\.\d{2})?) Dean/gi},
  {slug:"dallas-tx",venue:"Haywire Uptown",url:"https://www.haywirerestaurant.com/menu/uptown-dallas/brunch",pattern:/Western Burger our signature blend, Veldhuizen Redneck Cheddar, crispy bourbon onions, pickles, BBQ sauce, BBQ ranch mayo, toasted sesame bun (\d+\.\d{2}) Texas Plates/gi}
] as const;
type Source=typeof menuSources[number];

export function extractPrice(source:Source,html:string):number|null {
  const text=html.replace(/<!--[\s\S]*?-->/g," ").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi," ").replace(/<[^>]+>/g," ").replace(/&nbsp;/g," ").replace(/\s+/g," ");
  const matches=Array.from(text.matchAll(source.pattern));
  if (!matches.length) return null;
  // Multiple meal periods on one menu may repeat an order. Every price must agree.
  if (matches.length > 1 && (!("repeated" in source) ||
      matches.some(m=>Number(m[1])!==Number(matches[0][1])))) return null;
  const value=Number(matches[0][1]);
  return value>=1 && value<=50?value:null;
}

export async function checkMenus(slug:string) {
  const checked=new Map<string,{price:number,url:string,observed:string}>();
  await Promise.all(menuSources.filter(s=>s.slug===slug).map(async source=>{
    try{
      const res=await fetch(source.url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5500)});
      if(!res.ok||!res.headers.get("content-type")?.includes("text/html"))return;
      const html=await res.text();
      if(html.length>1500000)return;
      const price=extractPrice(source,html);
      if(price!==null)checked.set(source.venue,{price,url:source.url,observed:new Date().toISOString()});
    }catch{console.warn("Menu unavailable",source.venue)}
  }));
  return checked;
}

export function assemblePanel(slug:string, predictions:unknown, checked:Awaited<ReturnType<typeof checkMenus>>):RawPrice[] {
  const orders=panel[slug];
  if(!orders)throw Error("Unconfigured market: "+slug);
  const candidates=new Map<number,number>();
  const seen=new Set<number>();
  if(Array.isArray(predictions))for(const p of predictions){
    if(!Number.isInteger(p?.id)||!orders[p.id]||seen.has(p.id))throw Error("Unknown or duplicate menu ID");
    seen.add(p.id);
    if(typeof p.price==="number" && p.price>=1 && p.price<=50 && Math.abs(p.price*100-Math.round(p.price*100))<1e-7)candidates.set(p.id,p.price);
  }
  const rows:RawPrice[]=[];
  orders.forEach(([restaurant,burger,category],id)=>{
    if(closure(slug,restaurant))return;
    const source=menuSources.find(m=>m.slug===slug&&m.venue===restaurant);
    const evidence=checked.get(restaurant);
    // Never silently replace a failed source check with a generated estimate.
    const price=source ? (evidence?.url===source.url ? evidence.price : undefined) : candidates.get(id);
    if(price==null || !Number.isFinite(price)||price<1||price>50)return;
    rows.push({restaurant,burger,category,price,source:source?"official-menu":"model-estimate",
      website:source?.url??null,observed_at:source?evidence?.observed:undefined});
  });
  if(rows.length<0.8*orders.length||["fast_food","casual","premium"].some(t=>rows.filter(r=>r.category===t).length<2))
    throw Error("Panel held: fewer than 80% of planned listings or fewer than two per tier");
  return rows;
}

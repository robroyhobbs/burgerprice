import type {RawPrice} from "./types";

export const closures = [
  ["new-york-ny","The Spotted Pig","https://ny.eater.com/2020/1/26/21081512/spotted-pig-closed-ken-friedman-april-bloomfield-nyc-restaurants"],
  ["chicago-il","Grange Hall Burger Bar","https://chicago.eater.com/venue/8146/grange-hall-burger-bar"],
  ["boston-ma","Craigie on Main","https://boston.eater.com/restaurant-news/123200/fallow-kin-cambridge-restaurant-open-boston-sustainable-tasting-menu-vegetables"],
  ["washington-dc","Amsterdam Falafelshop","https://dc.eater.com/venue/10677/amsterdam-falafelshop"],
  ["dallas-tx","BrainDead Brewing","https://dallasexpress.com/lifestyle/braindead-brewing-closes-permanently/"],
  ["dallas-tx","Knife Dallas","https://knifedallas.com/"],
] as const;

const key = (name:string) => name.toLowerCase().trim().replace(/^the /,"").replace(/[^a-z0-9]/g,"");
export function closure(slug:string,restaurant:string) {
  return closures.find(([city,name])=>city===slug && key(name)===key(restaurant));
}

export function evidenceStatus(p:RawPrice) {
  return p.source==="official-menu" && p.observed_at && p.website?.startsWith("https://")
    ? "Menu checked" : "Estimate";
}

export function editionTitle(index:number, change?:number|null) {
  return "Burger Price Index at $"+index.toFixed(2)+
    (change!=null&&Number.isFinite(change)?" ("+(change>0?"+":"")+change.toFixed(1)+"%)":"");
}

export const correctedWeek = "2026-12-28";
export const correctedTitle = editionTitle(14.94,4.4);
export const correctedOverview = "The index rose from $14.31 to $14.94 across 20 cities, a 4.4% change in the weighted sample. In Austin, four of 13 restaurants were new to the sample. The city index gained 47.7%, while the nine returning restaurants averaged a 4.0% increase. Prices are estimates unless a menu check is shown.";

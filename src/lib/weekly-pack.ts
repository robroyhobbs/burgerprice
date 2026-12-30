import { CITY_ROSTER, isRosterCityLive } from "./city-roster";
import { chainPairs, formatWeek, money, type ChainSummary } from "./chain-prices";

export function weeklyPack(summaries: readonly ChainSummary[], week:string) {
  const rows = chainPairs(summaries);
  const roster = CITY_ROSTER.filter(c=>isRosterCityLive(c,week));
  const slugs = new Set(rows.map(r=>r.slug));
  if (summaries.find(s=>s.chain.slug==="big-mac")?.weekOf!==week ||
      !rows.length || rows.length!==roster.length || !roster.every(c=>slugs.has(c.slug)) ||
      rows.some(r=>![r.mac,r.shack].every(p=>Number.isFinite(p)&&p>0))) return null;
  const date = formatWeek(week);
  const cents = Math.round(rows.reduce((sum,r)=>sum+r.gap,0)/rows.length);
  const gap = money(Math.abs(cents)/100);
  const difference = cents===0 ? "the same as" : gap+(cents>0?" more than":" less than");
  const headline = "A ShackBurger averaged "+difference+" a Big Mac across "+rows.length+" cities.";
  const note = "BPI estimates for the week of "+date+". Standalone burgers before tax and delivery. Local prices may vary.";
  const link = (source:string,medium:string)=>"https://burgerprice.com/prices?utm_source="+source+"&utm_medium="+medium+"&utm_campaign=chain_gap_"+week.replaceAll("-","")+"#compare";
  const lines = rows.map(r=>r.name+" · Big Mac "+money(r.mac)+" · ShackBurger "+money(r.shack));
  const copy = ["# Burger Price Index · "+date,"## Social draft",headline,note,
    "Fries remain outside our mandate.",link("linkedin","social"),"## Newsletter draft",headline,
    "Two markets from this week’s comparison",lines[0],lines[lines.length-1],note,
    link("bpi_weekly","email"),"## Image description",headline,note,...lines].join("\n\n");
  const csv = ["Week,City,Big Mac estimate USD,ShackBurger estimate USD,ShackBurger minus Big Mac USD",
    ...rows.map(r=>[week,'"'+r.name.replaceAll('"','""')+'"',r.mac.toFixed(2),r.shack.toFixed(2),(r.gap/100).toFixed(2)].join(","))].join("\r\n")+"\r\n";
  return {week,date,rows,cents,copy,csv,note};
}

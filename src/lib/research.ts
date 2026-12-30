import { CITY_ROSTER,isRosterCityLive } from "./city-roster";
import { FOUNDING_CITY_SLUGS } from "./national";
import { calculateChange } from "./bpi";
import type { CityDashboardData } from "./types";

export const dollars=(v:number)=>"$"+v.toFixed(2);
export const weekLabel=(week:string)=>new Date(week+"T12:00:00Z").toLocaleDateString("en-US",{timeZone:"UTC",month:"short",day:"numeric",year:"numeric"});
export const shift=(day:string,n:number)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
export const pct=(v:number|null)=>v==null?"—":(v>0?"+":"")+v.toFixed(1)+"%";
export function markets(cities:CityDashboardData[]){
  return cities.flatMap(({city,history})=>{
    const prices=new Map<string,number>();
    for(const row of history){
      const week=row.week_of.slice(0,10);
      if(row.bpi_score>0 && Number.isFinite(row.bpi_score) && new Date(week).getUTCDay()===1)
        prices.set(week,row.bpi_score);
    }
    return prices.size?[{name:city.name,slug:city.slug,prices}]:[];
  }).sort((a,b)=>a.name.localeCompare(b.name));
}
export type Markets=ReturnType<typeof markets>;
export function widgetQuote(data:Markets,slug:string){
  const market=data.find(m=>m.slug===slug);
  if(slug!=="us"&&!market)return null;
  const weeks=[...new Set(data.flatMap(m=>[...m.prices.keys()]))].sort().reverse();
  for(const week of weeks){
    const names=market?[market.slug]:CITY_ROSTER.filter(c=>isRosterCityLive(c,week)).map(c=>c.slug);
    const average=(w:string)=>{
      const values=names.map(name=>data.find(m=>m.slug===name)?.prices.get(w));
      if(!values.length||values.some(v=>!v))return null;
      return Math.round(values.reduce<number>((sum,v)=>sum+Math.round(v!*100),0)/values.length)/100;
    };
    const value=average(week);
    if(value)return {week,value,name:market?.name??"US · "+names.length+" cities",change:calculateChange(value,average(shift(week,-7)))};
  }
  return null;
}
export function comparison(a:Markets[number],b:Markets[number],weeks:number) {
  const end=[...a.prices.keys(),...b.prices.keys()].sort().at(-1)!;
  return Array.from({length:weeks},(_,i)=>{
    const date=shift(end,(i+1-weeks)*7);
    const left=a.prices.get(date),right=b.prices.get(date);
    return {date,left,right,gap:left&&right?Math.round((left-right)*100)/100:null};
  });
}
export const founding=FOUNDING_CITY_SLUGS;

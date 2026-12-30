import {founding,shift,dollars,pct,type Markets} from "./research";
import {calculateChange} from "./bpi";

export const monthName=(month:string)=>new Date(month+"-01T12:00:00Z").toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"});
const mean=(values:number[])=>Math.round(values.reduce((sum,n)=>sum+Math.round(n*100),0)/values.length)/100;

// Start with the first full calendar month after automated collection began in September.
export function monthly(data:Markets,today=new Date().toISOString().slice(0,10)){
  const panel=data.filter(m=>founding.includes(m.slug));
  if(new Set(panel.map(m=>m.slug)).size!==founding.length || panel.length!==founding.length)return [];
  const weeks=[...panel[0].prices.keys()].filter(w=>w>="2026-10-01" && w<=today &&
    panel.every(m=>m.prices.has(w))).sort();
  const releases=[...new Set(weeks.map(w=>w.slice(0,7)))].flatMap(month=>{
    const dates=weeks.filter(w=>w.startsWith(month));
    if(dates.length<2)return [];
    const calendar:string[]=[];
    for(let day=month+"-01";day.startsWith(month);day=shift(day,1)){
      if(new Date(day).getUTCDay()===1)calendar.push(day);
    }
    const rows=panel.map(m=>({name:m.name,slug:m.slug,price:mean(dates.map(d=>m.prices.get(d)!))}))
      .sort((a,b)=>b.price-a.price||a.name.localeCompare(b.name));
    const price=mean(panel.flatMap(m=>dates.map(d=>m.prices.get(d)!)));
    return [{month,dates,calendar,rows,price,provisional:today.startsWith(month)}];
  });
  return releases.map((r,i)=>{
    const prior=releases[i-1]?.month===shift(r.month+"-01",-1).slice(0,7)?releases[i-1]:null;
    const change=calculateChange(r.price,prior?.price??null);
    const rows=r.rows.map(row=>({...row,change:calculateChange(row.price,prior?.rows.find(p=>p.slug===row.slug)?.price??null)}));
    const name=monthName(r.month);
    const headline=name+" Burger CPI"+(r.provisional?" (provisional)":"")+" · "+dollars(r.price)+(change==null?"":" · "+pct(change));
    const summary="The estimated burger index averaged "+dollars(r.price)+" across the original ten cities in "+name+
      (prior?" versus "+dollars(prior.price)+" in "+monthName(prior.month)+" ("+pct(change)+").":".")+
      " Coverage was "+r.dates.length+" of "+r.calendar.length+" Mondays.";
    return {...r,rows,name,change,headline,summary};
  }).reverse();
}
export type Release=ReturnType<typeof monthly>[number];

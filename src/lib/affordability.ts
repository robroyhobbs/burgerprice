import { buildSameStoreCheck } from "./same-store";
import { CITY_ROSTER, isRosterCityLive, wageFor } from "./city-roster";
import { calculateChange } from "./bpi";
import { closure, evidenceStatus } from "./quality";
import { formatChange, formatWeek, money } from "./chain-prices";
import type { CityDashboardData } from "./types";

export function affordability(cities: CityDashboardData[], through:string) {
  const weeks = [...new Set(cities.flatMap(c=>c.history.map(s=>s.week_of.slice(0,10))))]
    .filter(w=>w<=through).sort().reverse();
  for (const week of weeks) {
    const roster = CITY_ROSTER.filter(c=>isRosterCityLive(c,week));
    if (!roster.length) continue;
    const prior = new Date(Date.parse(week)-7*86400000).toISOString().slice(0,10);
    const rows = roster.flatMap(({slug,name})=>{
      const history=cities.find(c=>c.city.slug===slug)?.history;
      const current=history?.find(s=>s.week_of.slice(0,10)===week);
      if (!current || !(current.bpi_score>0) || !current.raw_prices?.length ||
          current.raw_prices.length!==current.sample_size) return [];
      const lastWeek=history?.find(s=>s.week_of.slice(0,10)===prior);
      const previous=lastWeek?.bpi_score ?? null;
      const matched=buildSameStoreCheck(current.raw_prices,lastWeek?.raw_prices);
      const wage=wageFor(slug,week)?.min_wage;
      const menu=current.raw_prices.filter(p=>!closure(slug,p.restaurant) && p.price>=1 && p.price<=50);
      if(!menu.length || !wage) return [];
      return [{slug,name,matched,index:current.bpi_score,previous,
        change:calculateChange(current.bpi_score,previous),
        minutes:Math.round(60*current.bpi_score/wage),wage,
        budget:menu.filter(p=>p.price<=10).length,count:menu.length,
        checked:menu.filter(p=>evidenceStatus(p)==="Menu checked").length}];
    }).sort((a,b)=>a.minutes-b.minutes || a.name.localeCompare(b.name));
    if(rows.length!==roster.length) continue;
    const mean=(values:number[])=>Math.round(values.reduce((s,v)=>s+Math.round(v*100),0)/values.length)/100;
    const index=mean(rows.map(r=>r.index));
    const previous=rows.every(r=>r.previous!=null && r.previous>0)?mean(rows.map(r=>r.previous!)):null;
    const change=calculateChange(index,previous);
    const total=rows.reduce((s,r)=>s+r.count,0);
    const budget=rows.reduce((s,r)=>s+r.budget,0);
    const checked=rows.reduce((s,r)=>s+r.checked,0);
    const first=rows[0],last=rows[rows.length-1];
    const mover=rows.filter(r=>r.change!==null).sort((a,b)=>Math.abs(b.change!)-Math.abs(a.change!))[0];
    const contrast=mover && mover.change && mover.matched?.avgChangePct!=null && mover.matched.rows.length>=3
      ? mover.name+" had the biggest percentage move. Its index changed by "+formatChange(mover.change)+
        ", while the average change at "+mover.matched.rows.length+" returning restaurants was "+formatChange(mover.matched.avgChangePct)+"."
      : null;
    const lead="The estimated Burger Price Index averaged "+money(index)+" across "+rows.length+" cities"+
      (change==null?".":" ("+formatChange(change)+" compared with "+money(previous!)+" a week earlier).");
    const power="At the local wage benchmarks, one index burger takes "+first.minutes+" minutes of work in "+first.name+" and "+last.minutes+" in "+last.name+".";
    const lunch=budget+" of "+total+" eligible listings came in at $10 or less.";
    return {week,rows,change,index,previous,contrast,lead,power,lunch,total,budget,checked};
  }
  return null;
}

export function reportDrafts(report: NonNullable<ReturnType<typeof affordability>>) {
  const campaign="burger_report_"+report.week.replaceAll("-","");
  const link=(source:string,medium:string)=>"https://burgerprice.com/burger-inflation?utm_source="+source+"&utm_medium="+medium+"&utm_campaign="+campaign;
  const note="Week of "+formatWeek(report.week)+". BPI uses estimated prices and recorded menu checks. Changes in the sample can move the index.";
  const lines=report.rows.map(r=>r.name+" · "+money(r.index)+" estimated index · "+r.minutes+" minutes at the local wage benchmark · "+r.budget+" of "+r.count+" listings at $10 or less.");
  return ["# Weekly affordability report","## Social draft",report.power,report.lunch,note,link("linkedin","social"),
    "## Newsletter draft",report.lead,...(report.contrast?[report.contrast]:[]),report.power,report.lunch,note,link("bpi_weekly","email"),
    "## Local press notes",note,...lines,link("local_press","referral")].join("\n\n");
}

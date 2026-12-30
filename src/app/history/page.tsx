import Link from "next/link";
import {getAllCities} from "@/lib/data";
import {getSiteBaseUrl} from "@/lib/json-ld";
import {markets,comparison,dollars,weekLabel} from "@/lib/research";
import {ResearchShell} from "@/components/research-shell";
import {ResearchCopy} from "@/components/research-copy";

export const dynamic="force-dynamic";
const title="Burger Price History by City | Compare US Burger Prices";
const description="Compare two cities over 4, 13, 26 or 52 weeks. Explore the weekly burger index, price gaps and downloadable city histories.";
export const metadata={title,description,alternates:{canonical:"/history"},openGraph:{title,description,url:"/history"}};
const price=(n:number|undefined)=>n?dollars(n):"—";
const signed=(gap:number|null)=>gap===null?"—":(gap<0?"−":gap>0?"+":"")+dollars(Math.abs(gap));

export default async function History({searchParams}:{searchParams:Promise<{city?:string;vs?:string;weeks?:string}>}){
  const q=await searchParams,cities=await getAllCities(),data=markets(cities);
  if(data.length<2)throw Error("Comparison requires two markets");
  const a=data.find(m=>m.slug===q.city)??data.find(m=>m.slug==="new-york-ny")??data[0];
  const b=data.find(m=>m.slug===q.vs&&m!==a)??data.find(m=>m.slug==="chicago-il"&&m!==a)??data.find(m=>m!==a)!;
  const weeks=[4,13,26,52].includes(Number(q.weeks))?Number(q.weeks):13;
  const rows=comparison(a,b,weeks);
  const pairs=rows.filter(r=>r.gap!==null);
  const latest=pairs.at(-1);
  const url=getSiteBaseUrl()+"/history?city="+a.slug+"&vs="+b.slug+"&weeks="+weeks;
  const values=rows.flatMap(r=>[r.left,r.right]).filter((v):v is number=>v!=null);
  const min=Math.floor(Math.min(...values))-1,max=Math.ceil(Math.max(...values))+1;
  const x=(i:number)=>88+i*814/(weeks-1),y=(n:number)=>220-196*(n-min)/(max-min);
  const series=[{market:a,key:"left",color:"var(--signal)"},{market:b,key:"right",color:"var(--teal)"}] as const;
  return <ResearchShell cities={cities} active="/history">
    <div className="kicker">Historical data · Weekly estimates</div>
    <h1>Burger price history</h1>
    <form key={url} action="/history">{series.map(({market,key})=><label key={key}>{key==="left"?"City":"Compare with"}
      <select defaultValue={market.slug} name={key==="left"?"city":"vs"}>{data.map(m=><option key={m.slug} value={m.slug}>{m.name}</option>)}</select></label>)}
      <label>Period<select name="weeks" defaultValue={weeks}>{[4,13,26,52].map(n=><option key={n} value={n}>{n} weeks</option>)}</select></label><button>Compare</button>
    </form>
    {q.vs===a.slug && <p>Choose two different cities. Showing {b.name} for comparison.</p>}
    <section className="research-panel">
      <div className="kicker">{pairs.length} shared weeks · {weekLabel(rows[0].date)} – {weekLabel(rows.at(-1)!.date)}</div>
      <div className="research-quotes">{series.map(({market,key,color})=><div key={key} style={{color}}>
        <Link href={"/cities/"+market.slug}>{key==="left"?"●":"◆"} {market.name}</Link><strong>{price(latest?.[key])}</strong></div>)}</div>
      {latest?<p>On {weekLabel(latest.date)}, the latest shared week, {a.name} {latest.gap===0?"matched "+b.name:"was "+dollars(Math.abs(latest.gap!))+(latest.gap!>0?" above ":" below ")+b.name}.</p>:<p>No shared week in this period. Try a longer range.</p>}
      <svg viewBox="0 0 940 280" role="img" aria-label={a.name+" and "+b.name+" weekly indices. Exact values follow in the table."}>
        {[0,1,2,3,4].map(i=>{const level=min+i*(max-min)/4;return <g key={i}><text x="0" y={y(level)+6} fill="currentColor" fontSize="17">${level.toFixed(1)}</text><line x1={88} x2={915} y1={y(level)} y2={y(level)} stroke="var(--line)"/></g>})}
        {series.map(({market,key,color})=><g key={key} fill={color}>{rows.map((r,i)=>{
          const v=r[key],last=rows[i-1]?.[key];if(v==null)return null;
          return <g key={r.date}><title>{market.name+" · "+weekLabel(r.date)+" · "+dollars(v)}</title>
          {last!=null&&<line x1={x(i-1)} y1={y(last)} x2={x(i)} y2={y(v)} stroke={color} strokeWidth={3} strokeDasharray={key==="right"?"8 4":undefined}/>}
          {key==="left"?<circle cx={x(i)} cy={y(v)} r={5}/>:<rect x={-4} y={-4} width={8} height={8} transform={"translate("+x(i)+" "+y(v)+") rotate(45)"}/>}</g>;
        })}</g>)}
        {[0,Math.floor(weeks/2),weeks-1].map(i=><text key={i} x={x(i)} y={264} textAnchor={i===0?"start":i===weeks-1?"end":"middle"} fontSize="19" fill="currentColor">{weekLabel(rows[i].date).split(",")[0]}</text>)}
      </svg>
      <p>Gaps mark missing observations. The chart uses each city’s tier-weighted index. Restaurant coverage can vary by week.</p>
      <ResearchCopy key={url} text={url} label="Copy comparison link" event="history_share"/>
    </section>
    <h2>Weekly prices</h2><p>Gap equals {a.name} minus {b.name}. Download CSV history for {series.map(({market},i)=><span key={market.slug}>{i===1?" or ":""}<a href={"/data/bpi.csv?city="+market.slug}>{market.name}</a></span>)}.</p>
    <table><thead><tr><th scope="col">Week of</th><th scope="col">{a.name}</th><th scope="col">{b.name}</th><th scope="col">Gap</th></tr></thead>
    <tbody>{rows.slice().reverse().map(r=><tr key={r.date}><th scope="row">{weekLabel(r.date)}</th><td>{price(r.left)}</td><td>{price(r.right)}</td><td>{signed(r.gap)}</td></tr>)}</tbody></table>
  </ResearchShell>;
}

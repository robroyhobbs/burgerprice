import Image from "next/image";
import {getAllCities} from "@/lib/data";
import {getSiteBaseUrl} from "@/lib/json-ld";
import {markets} from "@/lib/research";
import {ResearchShell} from "@/components/research-shell";
import {ResearchCopy} from "@/components/research-copy";

export const dynamic="force-dynamic";
export const metadata={title:"Free Burger Price Widgets for Publishers | BPI",description:"Embed a weekly city or national burger index with a link to the underlying data.",alternates:{canonical:"/widgets"}};

export default async function Widgets({searchParams}:{searchParams:Promise<{city?:string;theme?:string}>}){
  const cities=await getAllCities(),query=await searchParams;
  const choices=[{slug:"us",name:"United States"},...markets(cities)];
  const market=choices.find(m=>m.slug===query.city)??choices[0];
  const theme=query.theme==="dark"?"dark":"light";
  const base=getSiteBaseUrl();
  const src="/data/widget.svg?city="+market.slug+"&theme="+theme;
  const dest=base+(market.slug==="us"?"/":"/cities/"+market.slug);
  const alt=market.name+" weekly Burger Price Index";
  const snippet=`<a href="${dest}?utm_source=publisher&amp;utm_medium=embed"><img src="${base}${src.replace("&","&amp;")}" width="460" height="206" style="max-width:100%;height:auto" alt="${alt}"></a>`;
  return <ResearchShell cities={cities} active="/widgets">
    <div className="kicker">For publishers · Free to embed</div><h1>Burger price widgets</h1>
    <p>Give readers the latest weekly estimate for a city or the US market. The image updates at the same address each week.</p>
    <div className="research-split"><section><h2>Choose your market</h2>
    <form action="/widgets"><label>Market<select name="city" defaultValue={market.slug}>{choices.map(m=><option key={m.slug} value={m.slug}>{m.name}</option>)}</select></label>
    <label>Theme<select name="theme" defaultValue={theme}><option value="light">Light</option><option value="dark">Dark</option></select></label><button>Update preview</button></form>
    <Image unoptimized src={src} alt={alt} width={460} height={206} style={{width:"100%",maxWidth:460,height:"auto",marginTop:24}}/>
    </section><section><h2>Embed on your site</h2>
    <p>Paste this into an HTML block. Keep the link so readers can check the source. No script or account required.</p>
    <ResearchCopy key={src} text={snippet} label="Copy embed code" event="widget_copy" show/>
    <a href={src} download="burger-price-index.svg">Download SVG snapshot ↓</a>
    </section></div>
    <p>The US widget uses the latest week with a score for every tracked city. Weekly changes use the same cities on consecutive Mondays. <a href="/about#methodology">Read the methodology</a>.</p>
  </ResearchShell>;
}

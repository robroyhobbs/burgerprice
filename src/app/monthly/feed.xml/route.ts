import {getAllCities} from "@/lib/data";
import {markets} from "@/lib/research";
import {monthly} from "@/lib/monthly";
import {getSiteBaseUrl} from "@/lib/json-ld";
export const dynamic="force-dynamic";
const xml=(s:string)=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
export async function GET(){
  const base=xml(getSiteBaseUrl()+"/monthly");
  const releases=monthly(markets(await getAllCities())).filter(r=>!r.provisional);
  const items=releases.map(r=>{
    const url=base+"/"+r.month;
    return "<item><title>"+xml(r.headline)+"</title><link>"+url+"</link><guid>"+url+"</guid><description>"+xml(r.summary)+"</description></item>";
  }).join("");
  return new Response('<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Burger CPI · Monthly releases</title><link>'+base+'</link><description>Monthly burger price estimates across ten US cities.</description>'+items+'</channel></rss>',{headers:{"Content-Type":"application/rss+xml; charset=utf-8","Cache-Control":"public, max-age=900"}});
}

import {getAllCities} from "@/lib/data";
import {markets,widgetQuote,dollars,pct,weekLabel} from "@/lib/research";
export const dynamic="force-dynamic";

export async function GET(req:Request){
  const query=new URL(req.url).searchParams;
  const q=widgetQuote(markets(await getAllCities()),query.get("city")??"us");
  if(!q)return new Response("Unknown market or no complete data",{status:404});
  const dark=query.get("theme")==="dark";
  const [paper,ink,accent]=dark?["#101e20","#faf9f3","#ffa17c"]:["#faf9f3","#152024","#a63515"];
  const name=q.name.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 206" width="460" height="206" role="img">
  <title>${name} Burger Price Index · ${dollars(q.value)} · ${weekLabel(q.week)}</title>
  <rect width="460" height="206" fill="${paper}"/><path d="M0 3H460" stroke="${accent}" stroke-width="6"/>
  <g fill="${ink}" font-family="Arial,sans-serif" font-size="15">
  <text x="20" y="35" font-weight="bold" letter-spacing="1.2">BURGER PRICE INDEX</text>
  <text x="440" y="35" text-anchor="end">${weekLabel(q.week)}</text>
  <path d="M20 49H440 M20 159H440" stroke="${ink}" opacity=".4"/>
  <text x="20" y="80" font-size="22" font-weight="bold">${name}</text>
  <text x="18" y="140" font-family="Georgia,serif" font-weight="bold" font-size="60">${dollars(q.value)}</text>
  <text x="440" y="130" text-anchor="end" font-weight="bold" font-size="18" fill="${accent}">${q.change===null?"No prior week":pct(q.change)+" weekly"}</text>
  <text x="20" y="187">Weighted estimate</text><text x="440" y="187" text-anchor="end" font-weight="bold">burgerprice.com ↗</text></g></svg>`;
  return new Response(svg,{headers:{"Content-Type":"image/svg+xml; charset=utf-8","Cache-Control":"public, max-age=900, s-maxage=3600","X-Robots-Tag":"noindex","Access-Control-Allow-Origin":"*"}});
}

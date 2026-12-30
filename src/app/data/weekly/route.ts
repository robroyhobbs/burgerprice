import { affordability,reportDrafts } from "@/lib/affordability";
import { getAllCities } from "@/lib/data";
import { loadChainPageData } from "@/app/prices/loader";
import { getCurrentWeekOf } from "@/lib/week";
import { weeklyPack } from "@/lib/weekly-pack";
import { graphic } from "./card";

export const dynamic = "force-dynamic";

export async function GET(request:Request) {
  const format = new URL(request.url).searchParams.get("format") ?? "csv";
  if(!["png","csv","md"].includes(format))return new Response("Unknown format",{status:400});
  const {summaries} = await loadChainPageData();
  const pack = weeklyPack(summaries,getCurrentWeekOf());
  if(!pack)return new Response("Waiting for a complete current comparison.",{status:409});
  const headers = new Headers({
    "Content-Disposition": "attachment; filename=bpi-"+pack.week+"."+format,
    "X-BPI-Week": pack.week,
    "X-Robots-Tag":"noindex",
    "Cache-Control":"public, max-age=0, s-maxage=300",
  });
  if(format==="png")return graphic(pack,headers);
  headers.set("Content-Type",format==="md"?"text/markdown; charset=utf-8":"text/csv; charset=utf-8");
  if(format==="md"){
    const report=affordability(await getAllCities(),pack.week);
    if(!report || report.week!==pack.week)return new Response("Report pending",{status:409});
    return new Response(pack.copy+"\n\n"+reportDrafts(report),{headers});
  }
  return new Response(pack.csv,{headers});
}

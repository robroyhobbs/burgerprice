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
  return new Response(format==="md"?pack.copy:pack.csv,{headers});
}

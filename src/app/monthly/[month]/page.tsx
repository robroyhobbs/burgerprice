import {cache} from "react";
import {notFound} from "next/navigation";
import {getAllCities} from "@/lib/data";
import {markets} from "@/lib/research";
import {monthly} from "@/lib/monthly";
import {ResearchShell} from "@/components/research-shell";
import {MonthlyReport} from "@/components/monthly-report";

export const dynamic="force-dynamic";
type Props={params:Promise<{month:string}>};
const load=cache(async(month:string)=>{
  if(!/^\d{4}-\d{2}$/.test(month))notFound();
  const cities=await getAllCities(),all=monthly(markets(cities));
  const issue=all.find(r=>r.month===month);
  if(!issue)notFound();
  return {cities,issue,all};
});
export async function generateMetadata({params}:Props){
  const {issue}=await load((await params).month);
  const url="/monthly/"+issue.month,title=issue.headline,description=issue.summary;
  return {title,description,alternates:{canonical:url},openGraph:{title,description,url,type:"article"},twitter:{title,description}};
}
export default async function ReleasePage({params}:Props){
  const {cities,issue,all}=await load((await params).month);
  return <ResearchShell cities={cities} active="/monthly"><MonthlyReport issue={issue} all={all}/></ResearchShell>;
}

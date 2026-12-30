import Link from "next/link";
import {getAllCities} from "@/lib/data";
import {markets} from "@/lib/research";
import {monthly} from "@/lib/monthly";
import {ResearchShell} from "@/components/research-shell";
export const dynamic="force-dynamic";
const title="Monthly Burger CPI | US Burger Price Index Releases";
const description="Follow the monthly burger price index for ten US cities with coverage, city averages and month-over-month changes.";
export const metadata={title,description,alternates:{canonical:"/monthly",types:{"application/rss+xml":"/monthly/feed.xml"}},openGraph:{title,description,url:"/monthly"}};

export default async function Archive(){
  const cities=await getAllCities(),issues=monthly(markets(cities));
  return <ResearchShell cities={cities} active="/monthly">
    <div className="kicker">Monthly research · Original ten cities</div>
    <h1>Monthly Burger CPI</h1>
    <p>One basket of cities, tracked over time. This independent measure averages estimated burger prices across the ten original BPI markets. It is separate from the official Consumer Price Index.</p>
    {issues.map(issue=><section className="research-panel" key={issue.month}>
      <div className="kicker">{issue.provisional?"Provisional · Month in progress":"Monthly release"}</div>
      <h2><Link href={"/monthly/"+issue.month}>{issue.headline} →</Link></h2><p>{issue.summary}</p>
    </section>)}
    {!issues.length&&<p>Waiting for two complete weeks of data.</p>}
    <p>The series starts in October 2026, the first full month of automated collection. Each issue uses only Mondays with all ten markets represented. The current month stays provisional until the next month begins.</p>
    <a href="/monthly/feed.xml">Follow closed monthly releases via RSS →</a>
  </ResearchShell>;
}

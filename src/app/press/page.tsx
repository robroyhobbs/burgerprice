import Link from "next/link";
import {getAllCities} from "@/lib/data";
import {getSiteBaseUrl} from "@/lib/json-ld";
import {markets,widgetQuote,weekLabel,dollars} from "@/lib/research";
import {ResearchShell} from "@/components/research-shell";
import {ResearchCopy} from "@/components/research-copy";
import {getCurrentWeekOf} from "@/lib/week";
import {weeklyPack} from "@/lib/weekly-pack";
import {buildChainSummaries} from "@/lib/chain-prices";
import {CHAINS} from "@/lib/chain-items";

export const dynamic="force-dynamic";
const title="Burger Price Index | Press and Research";
const description="Source weekly burger prices, charts, monthly releases and city data for reporting. Find citation guidance and free widgets.";
export const metadata={title,description,alternates:{canonical:"/press"},openGraph:{title,description,url:"/press"}};

export default async function Press(){
  const cities=await getAllCities();
  const q=widgetQuote(markets(cities),"us");
  const pack=weeklyPack(buildChainSummaries(CHAINS,cities),getCurrentWeekOf());
  const citation=q?"Burger Price Index, week of "+weekLabel(q.week)+". The estimated US index was "+dollars(q.value)+" ("+q.name+"). "+getSiteBaseUrl()+"/about#methodology":"";
  return <ResearchShell active="/press" cities={cities}>
    <div className="kicker">For reporters and publishers</div><h1>Press and research</h1>
    <p>Burger Price Index tracks estimated burger prices across US cities. We publish a weekly benchmark, city comparisons and a monthly series that keeps the same ten cities.</p>
    <div className="research-split"><section><h2>Quote the index</h2>
      {q && <><div className="kicker">Latest complete week</div><p>{citation}</p><ResearchCopy label="Copy citation" text={citation} event="press_citation"/></>}
      <p>Most prices are model estimates. A menu check records a posted price on a specific date. Changes in coverage can affect the result. <Link href="/about#data-sources">Methodology and corrections</Link></p>
    </section><section><h2>Reporting tools</h2>
      <div className="research-links"><Link href="/monthly">Monthly Burger CPI releases →</Link>
      <Link href="/burger-inflation">Weekly affordability report →</Link>
      <Link href="/history">Compare two city histories →</Link>
      <Link href="/widgets">Embed a live price widget →</Link>
      <a href="/data/bpi.csv">All city histories · CSV ↓</a><a href="/data/bpi.json">All city histories · JSON ↓</a></div>
    </section></div>
    <h2>Chart of the week</h2>
    {pack?<><p>Big Mac vs. ShackBurger · {pack.rows.length} cities · {pack.date}</p>
      <div className="research-links"><a href="/data/weekly?format=png">Social graphic · PNG ↓</a><a href="/data/weekly?format=csv">Chart data · CSV ↓</a><a href="/data/weekly?format=md">Captions, alt text and city notes ↓</a></div></>:<p>Awaiting complete prices for this week. <Link href="/prices">See the latest comparison</Link>.</p>}
    <h2>Reuse and attribution</h2>
    <p>Data is available under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Credit Burger Price Index, link to the source and license, and indicate any changes.</p>
    <p>Follow the <a href="/feed.xml">weekly feed</a> or subscribe to <a href="/monthly/feed.xml">monthly releases via RSS</a>.</p>
  </ResearchShell>;
}

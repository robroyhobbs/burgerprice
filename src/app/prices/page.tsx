import { weeklyPack } from "@/lib/weekly-pack";
import { getCurrentWeekOf } from "@/lib/week";
import { ChainComparison } from "@/components/chain-comparison";
import { chainPairs } from "@/lib/chain-prices";
import Link from "next/link";
import type { Metadata } from "next";
import {
  buildPricesIndexJsonLd,
  formatWeek,
  money,
  pricesIndexDescription,
  pricesIndexFaqItems,
  pricesIndexTitle,
} from "@/lib/chain-prices";
import { getSiteBaseUrl } from "@/lib/json-ld";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { PrintDelayNotice } from "@/components/print-delay-notice";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ChainPriceStrip } from "@/components/chain-price-strip";
import { loadChainPageData } from "./loader";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const { summaries } = await loadChainPageData();
  const title = pricesIndexTitle(summaries);
  const description = pricesIndexDescription(summaries);
  const canonical = `${getSiteBaseUrl()}/prices`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      images: [
        {
          url: "/api/og",
          width: 1200,
          height: 630,
          alt: "Burger Price Index share card",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/api/og"],
    },
  };
}

export default async function PricesIndexPage() {
  const { header, summaries } = await loadChainPageData();
  const faqItems = pricesIndexFaqItems(summaries);
  const jsonLd = buildPricesIndexJsonLd(summaries, faqItems);
  const weekOf = summaries.map((s) => s.weekOf).sort().at(-1) ?? null;

  return (
    <div className="min-h-screen bg-paper dark:bg-grill">
      {jsonLd.map((block, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(block) }}
        />
      ))}
      <Header cities={header} />
      <PrintDelayNotice weekOf={weekOf} />
      <main id="main-content" tabIndex={-1} className="prices-paper">
        <section className="max-w-7xl mx-auto px-6 pt-10 pb-2">
          <Breadcrumbs
            className="mb-4"
            crumbs={[
              { name: "Home", path: "/" },
              { name: "Chain Prices", path: "/prices" },
            ]}
          />
          <p className="text-xs uppercase tracking-widest text-gray-400 font-medium mb-3">
            Chain tape{weekOf ? ` · Week of ${formatWeek(weekOf)}` : ""}
          </p>
          <h1 className="font-headline text-3xl md:text-5xl text-ketchup dark:text-mustard mb-3">
            Chain burger prices by city
          </h1>
          <p className="text-gray-500 dark:text-gray-400 max-w-2xl">
            Compare estimated standalone prices before taxes and delivery fees.
          </p>
        </section>

        <nav aria-label="Burger price guides" className="flex gap-4 flex-wrap underline" style={{width:"var(--measure)",margin:"12px auto 24px"}}>
          {summaries.map(s=><Link key={s.chain.slug} href={"/prices/"+s.chain.slug}>{s.chain.label}</Link>)}
        </nav>
        {weekOf && <ChainComparison rows={chainPairs(summaries)} week={formatWeek(weekOf)} />}
        {weeklyPack(summaries,getCurrentWeekOf()) && <aside className="weekly-downloads">
          <strong>Download this week’s comparison</strong>
          <a href="/data/weekly?format=png">Chart (PNG)</a>
          <a href="/data/weekly?format=csv">Prices (CSV)</a>
          <a href="/data/weekly?format=md">Captions and alt text (MD)</a>
        </aside>}
        <ChainPriceStrip summaries={summaries} heading="Tracked this week" />

        {summaries.length > 0 ? (
          <section className="max-w-7xl mx-auto px-6 pb-6">
            <div className="bg-white dark:bg-grill-light rounded-3xl border border-gray-200 dark:border-grill-lighter overflow-x-auto">
              <table className="w-full text-left">
                <caption className="sr-only">Chain burger prices, national average</caption>
                <thead>
                  <tr className="border-b border-gray-100 dark:border-grill-lighter text-[10px] uppercase tracking-widest text-gray-400 font-medium">
                    <th scope="col" className="px-6 py-3">Chain item</th>
                    <th scope="col" className="px-3 py-3 text-right">Average</th>
                    <th scope="col" className="px-3 py-3 text-right">Range</th>
                    <th scope="col" className="px-6 py-3 text-right">Cities</th>
                  </tr>
                </thead>
                <tbody>
                  {summaries.map((s) => (
                    <tr
                      key={s.chain.slug}
                      className="border-b border-gray-50 dark:border-grill-lighter/50 last:border-b-0"
                    >
                      <th scope="row" className="px-6 py-3 font-medium">
                        <Link
                          href={`/prices/${s.chain.slug}`}
                          className="text-gray-900 dark:text-white hover:text-ketchup dark:hover:text-mustard transition-colors"
                        >
                          {s.chain.chain} {s.chain.item}
                        </Link>
                      </th>
                      <td className="px-3 py-3 text-right bpi-number font-bold text-gray-900 dark:text-white">
                        {money(s.average)}<span className="price-line" aria-hidden><i style={{width:(s.average/Math.max(s.high,1)*100)+"%"}}/></span>
                      </td>
                      <td className="px-3 py-3 text-right bpi-number text-sm text-gray-500 dark:text-gray-400">
                        {money(s.low)}–{money(s.high)}
                      </td>
                      <td className="px-6 py-3 text-right bpi-number text-sm text-gray-500 dark:text-gray-400">
                        {s.cityCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section className="max-w-7xl mx-auto px-6 pb-6">
            <p className="text-gray-400">
              Chain prices appear once enough cities print the same item.
            </p>
          </section>
        )}

        <section className="max-w-7xl mx-auto px-6 py-8">
          <h2 className="font-headline text-2xl text-ketchup dark:text-mustard mb-6">
            Chain prices FAQ
          </h2>
          <div className="space-y-4">
            {faqItems.map((item) => (
              <details
                key={item.q}
                className="group bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter px-5 py-4"
              >
                <summary className="cursor-pointer list-none flex items-center justify-between gap-4 font-medium text-gray-900 dark:text-white">
                  {item.q}
                  <span className="text-gray-300 dark:text-gray-600 group-open:rotate-45 transition-transform text-lg leading-none">
                    +
                  </span>
                </summary>
                <p className="mt-3 text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
          <p className="text-xs text-gray-400 mt-6">
            Prefer the city view?{" "}
            <Link href="/cities" className="text-ketchup dark:text-mustard hover:underline">
              All cities
            </Link>
            {" · "}
            <Link href="/rankings" className="text-ketchup dark:text-mustard hover:underline">
              Weekly rankings
            </Link>
            {" · "}
            <Link href="/about" className="text-ketchup dark:text-mustard hover:underline">
              Methodology
            </Link>
            .
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
}

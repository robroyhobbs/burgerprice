import {
  getLatestNewsletter,
  getAllNewsletters,
} from "@/lib/newsletter-data";
import { getAllCities, getNationalBpiHistory } from "@/lib/data";
import { Header } from "@/components/header";
import { headerCities } from "@/lib/header-cities";
import { Footer } from "@/components/footer";
import { NewsletterEdition } from "@/components/newsletter-edition";
import { buildWeekSameStoreReads } from "@/lib/same-store";
import {
  filterRecordPrintsBySameStore,
  findRecordPrintsForWeek,
} from "@/lib/city-readout";
import { buildBoardShakeupForWeek } from "@/lib/rank-ladder";
import { buildPurchasingPowerBriefForWeek } from "@/lib/newsletter-purchasing-power";
import { buildMomentumBriefForWeek } from "@/lib/newsletter-momentum";
import { buildSinceTrackingBriefForWeek } from "@/lib/newsletter-since-tracking";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { NewsletterForm } from "@/components/newsletter-form";
import { ShareStrip } from "@/components/share-strip";
import {
  buildNewsletterCaption,
  newsletterOgPath,
  newsletterRankShareClause,
  newsletterShareUrl,
} from "@/lib/share";
import {
  NEWSLETTER_FAQ_ITEMS,
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  buildWebPageJsonLd,
  getSiteBaseUrl,
} from "@/lib/json-ld";
import { stripNewsletterBrandPrefix } from "@/lib/newsletter-headline";
import Link from "next/link";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

const TITLE = "BPI Weekly Newsletter | Burger Price Index";

function newsletterDescription(count: number): string {
  const coverage = count > 0 ? `${count} US cities` : "US cities";
  return `The weekly Burger Price Index market report. Financial analysis of burger prices across ${coverage}, delivered with the gravitas of a Wall Street trading desk.`;
}

async function latestBoardCount(): Promise<number> {
  const cities = await getAllCities();
  const history = getNationalBpiHistory(cities);
  if (history.length > 0) return history[history.length - 1].city_count;
  return cities.length;
}

const NEWSLETTER_CRUMBS = [
  { name: "Home", path: "/" },
  { name: "Newsletter", path: "/newsletter" },
];

export async function generateMetadata(): Promise<Metadata> {
  const [latest, boardCount] = await Promise.all([
    getLatestNewsletter(),
    latestBoardCount(),
  ]);
  const weekOf = latest?.week_of;
  const ogImage = newsletterOgPath(weekOf);
  const canonical = `${getSiteBaseUrl()}/newsletter`;
  let title = TITLE;
  let description = newsletterDescription(boardCount);
  if (latest?.headline) {
    const editionHeadline = stripNewsletterBrandPrefix(latest.headline);
    title = `${editionHeadline} | BPI Weekly`;
    description = `BPI Weekly — week of ${latest.week_of}: ${editionHeadline}`;
  }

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
          url: ogImage,
          width: 1200,
          height: 630,
          alt: "BPI Weekly Newsletter",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

function NewsletterFaq() {
  return (
    <section className="max-w-4xl mx-auto mt-12" aria-labelledby="newsletter-faq">
      <h2
        id="newsletter-faq"
        className="text-[11px] text-green-500/60 font-mono font-bold uppercase tracking-[0.2em] mb-4"
      >
        Newsletter FAQ
      </h2>
      <div className="space-y-3">
        {NEWSLETTER_FAQ_ITEMS.map((item) => (
          <details
            key={item.q}
            className="group bg-[#0d0d1a] border border-[#1a3a1a] rounded-2xl px-5 py-4"
          >
            <summary className="cursor-pointer list-none font-medium text-sm text-gray-200 flex items-center justify-between gap-4">
              {item.q}
              <span className="text-green-500/30 group-open:rotate-45 transition-transform text-lg leading-none">
                +
              </span>
            </summary>
            <p className="mt-3 text-sm text-gray-400 leading-relaxed">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export default async function NewsletterPage() {
  const [latest, allEditions, cities] = await Promise.all([
    getLatestNewsletter(),
    getAllNewsletters(),
    getAllCities(),
  ]);
  const history = getNationalBpiHistory(cities);
  const boardCount =
    history.length > 0 ? history[history.length - 1].city_count : cities.length;
  const description = newsletterDescription(boardCount);

  const crumbs = [...NEWSLETTER_CRUMBS];
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(crumbs);
  const webpageJsonLd = buildWebPageJsonLd({
    name: TITLE,
    description,
    path: "/newsletter",
    dateModified: latest?.week_of ?? null,
  });
  const faqJsonLd = buildFaqPageJsonLd(NEWSLETTER_FAQ_ITEMS);
  const jsonLd = [webpageJsonLd, faqJsonLd, breadcrumbJsonLd];

  if (!latest) {
    return (
      <div className="min-h-screen weekly">
        {jsonLd.map((block, i) => (
          <script
            key={i}
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(block) }}
          />
        ))}
        <Header cities={headerCities(cities)} />
        <main id="main-content" tabIndex={-1} className="weekly-body">
          <div className="py-20 px-6">
            <div className="max-w-4xl mx-auto text-center">
              <Breadcrumbs className="mb-8" crumbs={crumbs} />
              <div className="text-6xl mb-6">📰</div>
              <h1 className="font-headline text-3xl text-green-400 mb-4">
                BPI Weekly Newsletter
              </h1>
              <p className="text-gray-400 text-lg mb-8">
                Our analysts are preparing the inaugural edition. Check back soon.
              </p>
            </div>
            <NewsletterForm
              variant="compact"

              source="newsletter"
              className="max-w-4xl mx-auto mt-2 text-left"
            />
            <NewsletterFaq />
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // The archive lists every edition, including the featured latest one, so
  // the current week always has a permalink here (search engines and readers
  // otherwise only saw editions up to last week).
  const archiveEditions = allEditions.some((e) => e.week_of === latest.week_of)
    ? allEditions
    : [{ week_of: latest.week_of, headline: latest.headline }, ...allEditions];

  const shareUrl = newsletterShareUrl(latest.week_of);
  const weekKey = String(latest.week_of).slice(0, 10);
  const shakeup = buildBoardShakeupForWeek(cities, weekKey);
  const sameStoreReads = buildWeekSameStoreReads(cities, weekKey);
  const records = filterRecordPrintsBySameStore(
    findRecordPrintsForWeek(cities, weekKey),
    sameStoreReads,
  );
  const purchasingPower = buildPurchasingPowerBriefForWeek(cities, weekKey);
  const momentum = buildMomentumBriefForWeek(cities, weekKey);
  const sinceTracking = buildSinceTrackingBriefForWeek(cities, weekKey);
  const caption = buildNewsletterCaption({
    weekOf: latest.week_of,
    headline: latest.headline,
    rankLine: newsletterRankShareClause(shakeup),
  });

  return (
    <div className="min-h-screen weekly">
      {jsonLd.map((block, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(block) }}
        />
      ))}
      <Header cities={headerCities(cities)} />
      <main id="main-content" tabIndex={-1} className="weekly-body">
        <div className="py-10 px-6">
          <div className="max-w-4xl mx-auto mb-6">
            <Breadcrumbs crumbs={crumbs} />
          </div>

          <NewsletterForm
            variant="compact"

            source="newsletter"
            className="max-w-4xl mx-auto mb-8"
          />

          {/* Latest Edition */}
          <NewsletterEdition
            weekOf={latest.week_of}
            headline={latest.headline}
            sections={latest.sections}
            shakeup={shakeup}
            records={records}
            purchasingPower={purchasingPower}
            momentum={momentum}
            sinceTracking={sinceTracking}
            sameStore={Object.fromEntries(sameStoreReads)}
          />

          <div className="max-w-4xl mx-auto">
            <ShareStrip
              shareUrl={shareUrl}
              caption={caption}
              label="SHARE THE PRINT"
            />
          </div>

          {/* Archive */}
          {archiveEditions.length > 0 && (
            <div className="max-w-4xl mx-auto mt-12">
              <h2 className="text-[11px] text-green-500/60 font-mono font-bold uppercase tracking-[0.2em] mb-4">
                All Editions
              </h2>
              <div className="bg-[#0d0d1a] border border-[#1a3a1a] rounded-2xl divide-y divide-[#1a3a1a]">
                {archiveEditions.map((edition) => (
                  <Link
                    key={edition.week_of}
                    href={`/newsletter/${edition.week_of}`}
                    className="block px-6 py-4 hover:bg-[#0f1a0f] transition-colors group"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs text-green-500/50 font-mono">
                          {new Date(
                            edition.week_of + "T00:00:00",
                          ).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                          {edition.week_of === latest.week_of && (
                            <span className="ml-2 text-green-400 font-bold uppercase tracking-wider">
                              Latest
                            </span>
                          )}
                        </span>
                        <h3 className="text-sm text-gray-300 group-hover:text-green-400 transition-colors mt-0.5">
                          {edition.headline}
                        </h3>
                      </div>
                      <span className="text-green-500/30 group-hover:text-green-400 transition-colors">
                        &rarr;
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <NewsletterFaq />
        </div>
      </main>
      <Footer />
    </div>
  );
}

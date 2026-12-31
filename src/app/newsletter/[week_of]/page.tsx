import {
  getAllNewsletters,
  getLatestNewsletter,
  getNewsletterByWeek,
} from "@/lib/newsletter-data";
import { getAllCities } from "@/lib/data";
import { Header } from "@/components/header";
import { headerCities } from "@/lib/header-cities";
import { Footer } from "@/components/footer";
import { NewsletterEdition } from "@/components/newsletter-edition";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ShareStrip } from "@/components/share-strip";
import { EditionNav } from "@/components/edition-nav";
import { NewsletterForm } from "@/components/newsletter-form";
import { issueSubscribeSource } from "@/lib/subscribe-copy";
import { buildWeekSameStoreReads } from "@/lib/same-store";
import {
  filterRecordPrintsBySameStore,
  findRecordPrintsForWeek,
} from "@/lib/city-readout";
import { buildBoardShakeupForWeek } from "@/lib/rank-ladder";
import { buildPurchasingPowerBriefForWeek } from "@/lib/newsletter-purchasing-power";
import { buildMomentumBriefForWeek } from "@/lib/newsletter-momentum";
import { buildSinceTrackingBriefForWeek } from "@/lib/newsletter-since-tracking";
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
import {
  buildEditionMetaDescription,
  stripNewsletterBrandPrefix,
} from "@/lib/newsletter-headline";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

interface PageProps {
  params: Promise<{ week_of: string }>;
}

function editionMetaTitle(headline: string): string {
  return `${stripNewsletterBrandPrefix(headline)} | BPI Weekly`;
}

function weekOfLabel(weekOf: string): string {
  const formatted = new Date(weekOf + "T00:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return `Week of ${formatted}`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { week_of } = await params;
  const newsletter = await getNewsletterByWeek(week_of);
  if (!newsletter) return { title: "Not Found" };

  const title = editionMetaTitle(newsletter.headline);
  const weekKey = String(newsletter.week_of).slice(0, 10);
  const cities = await getAllCities();
  const shakeup = buildBoardShakeupForWeek(cities, weekKey);
  const description = buildEditionMetaDescription({
    weekOf: weekKey,
    climber: shakeup?.climber ?? null,
    slider: shakeup?.slider ?? null,
    spread: newsletter.sections?.theSpread ?? null,
  });
  const ogImage = newsletterOgPath(week_of);
  const canonical = `${getSiteBaseUrl()}/newsletter/${week_of}`;

  // Only the latest edition is indexable. Archived issues are thin and eat
  // crawl budget, so they render normally for readers but are noindex,follow.
  // If the latest edition can't be determined, default to noindex.
  const latest = await getLatestNewsletter();
  const latestWeek = latest ? String(latest.week_of).slice(0, 10) : null;
  const isLatest = latestWeek !== null && latestWeek === week_of;

  return {
    title,
    description,
    alternates: { canonical },
    ...(isLatest ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      title,
      description,
      url: canonical,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: newsletter.headline,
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

export default async function NewsletterEditionPage({ params }: PageProps) {
  const { week_of } = await params;
  const [newsletter, cities, editions] = await Promise.all([
    getNewsletterByWeek(week_of),
    getAllCities(),
    getAllNewsletters(),
  ]);

  if (!newsletter) {
    notFound();
  }

  const weekKey = String(newsletter.week_of).slice(0, 10);
  const shakeup = buildBoardShakeupForWeek(cities, weekKey);
  const sameStoreReads = buildWeekSameStoreReads(cities, weekKey);
  const records = filterRecordPrintsBySameStore(
    findRecordPrintsForWeek(cities, weekKey),
    sameStoreReads,
  );
  const purchasingPower = buildPurchasingPowerBriefForWeek(cities, weekKey);
  const momentum = buildMomentumBriefForWeek(cities, weekKey);
  const sinceTracking = buildSinceTrackingBriefForWeek(cities, weekKey);
  const shareUrl = newsletterShareUrl(newsletter.week_of);
  const caption = buildNewsletterCaption({
    weekOf: newsletter.week_of,
    headline: newsletter.headline,
    rankLine: newsletterRankShareClause(shakeup),
  });
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Newsletter", path: "/newsletter" },
    {
      name: weekOfLabel(weekKey),
      path: `/newsletter/${week_of}`,
    },
  ];
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(crumbs);
  const sameStore = Object.fromEntries(sameStoreReads);

  // editions are sorted newest first; neighbors by week_of key.
  const editionKeys = editions.map((e) => ({
    week_of: String(e.week_of).slice(0, 10),
    headline: e.headline,
  }));
  const idx = editionKeys.findIndex((e) => e.week_of === weekKey);
  const newer = idx > 0 ? editionKeys[idx - 1] : null;
  const older =
    idx >= 0 && idx < editionKeys.length - 1 ? editionKeys[idx + 1] : null;
  const webpageJsonLd = buildWebPageJsonLd({
    name: editionMetaTitle(newsletter.headline),
    description: buildEditionMetaDescription({
      weekOf: weekKey,
      climber: shakeup?.climber ?? null,
      slider: shakeup?.slider ?? null,
      spread: newsletter.sections?.theSpread ?? null,
    }),
    path: `/newsletter/${week_of}`,
    dateModified: weekKey,
  });
  const faqJsonLd = buildFaqPageJsonLd(NEWSLETTER_FAQ_ITEMS);

  return (
    <div className="min-h-screen weekly">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webpageJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <Header cities={headerCities(cities)} />
      <main id="main-content" tabIndex={-1} className="weekly-body">
        <div className="py-10 px-6">
          <div className="max-w-4xl mx-auto mb-6">
            <Breadcrumbs crumbs={crumbs} />
          </div>

          <NewsletterEdition
            weekOf={newsletter.week_of}
            headline={newsletter.headline}
            sections={newsletter.sections}
            sameStore={sameStore}
            shakeup={shakeup}
            records={records}
            purchasingPower={purchasingPower}
            momentum={momentum}
            sinceTracking={sinceTracking}
          />

          <div className="max-w-4xl mx-auto">
            <ShareStrip
              shareUrl={shareUrl}
              caption={caption}
              label="SHARE THE PRINT"
            />
            <EditionNav older={older} newer={newer} />
            <NewsletterForm
              variant="compact"

              source={issueSubscribeSource(weekKey)}
              className="mt-10"
            />
          </div>

          <section
            className="max-w-4xl mx-auto mt-12"
            aria-labelledby="newsletter-faq"
          >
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
                  <p className="mt-3 text-sm text-gray-400 leading-relaxed">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}

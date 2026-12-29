import Link from "next/link";
import type { Metadata } from "next";
import { getAllCities, getNationalBpiHistory } from "@/lib/data";
import { slugsOnWeek } from "@/lib/national";
import { Header } from "@/components/header";
import { headerCities } from "@/lib/header-cities";
import { Footer } from "@/components/footer";
import { ShareStrip } from "@/components/share-strip";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { buildBreadcrumbJsonLd, getSiteBaseUrl } from "@/lib/json-ld";
import {
  aboutOgPath,
  aboutShareUrl,
  buildAboutCaption,
} from "@/lib/share";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

const TITLE = "About | Burger Price Index";
const canonical = `${getSiteBaseUrl()}/about`;

function aboutDescription(count: number): string {
  const coverage = count > 0 ? `${count} US cities` : "US cities";
  return `How the Burger Price Index prices America's favorite economic barometer — weighted fast-food, casual, and gourmet burgers across ${coverage}. Bloomberg Terminal rigor. Wendy's frostiness. Not financial advice.`;
}

function joinCityNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

function boardThisWeek(cities: Awaited<ReturnType<typeof getAllCities>>): {
  count: number;
  names: string[];
} {
  const history = getNationalBpiHistory(cities);
  const latest = history.length > 0 ? history[history.length - 1] : null;
  const series = cities.map((row) => ({
    slug: row.city.slug,
    history: row.history,
  }));
  const onBoard = latest
    ? new Set(slugsOnWeek(series, latest.week_of))
    : null;
  const names = cities
    .filter((city) => onBoard == null || onBoard.has(city.city.slug))
    .map((city) => city.city.name)
    .sort((a, b) => a.localeCompare(b));
  return { count: names.length, names };
}

export async function generateMetadata(): Promise<Metadata> {
  const { count } = boardThisWeek(await getAllCities());
  const description = aboutDescription(count);
  return {
    title: TITLE,
    description,
    alternates: { canonical },
    openGraph: {
      title: TITLE,
      description,
      url: canonical,
      images: [
        {
          url: aboutOgPath(),
          width: 1200,
          height: 630,
          alt: "Burger Price Index — how we print the BPI",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: TITLE,
      description,
      images: [aboutOgPath()],
    },
  };
}

const FAQ_ITEMS = [
  {
    q: "How often does the BPI update?",
    a: "Weekly. After each collection run clears, we reprint city scores, week-over-week changes, and the national average. The health endpoint’s latest_week is the Monday that labels the print.",
  },
  {
    q: "What goes into a city’s BPI score?",
    a: "A weighted average of burger prices from about 10–15 restaurants per city: Fast Food 20%, Casual/Diner 40%, Premium/Gourmet 40%. Same recipe every week so city ranks stay comparable.",
  },
  {
    q: "Why weight casual and premium more than fast food?",
    a: "National chains often set menu prices from HQ. Local diners and gourmet spots move with rent, labor, and beef — so we lean the index toward the local dining economy.",
  },
  {
    q: "Where do the prices come from?",
    a: "Restaurant menus, delivery platforms (DoorDash, Uber Eats), and restaurant websites. AI-assisted research compiles the week’s sample; humans review for accuracy before it hits the tape.",
  },
  {
    q: "What gets filtered out?",
    a: "Outliers below $1 or above $50. That keeps kids’-menu oddities and tasting-menu curiosities from warping the index.",
  },
  {
    q: "What does “Basket mix” vs “Real move” mean?",
    a: "Each week we also run a same-store check: only restaurants priced on both weeks’ tape, matched by name, averaged per spot. If that same-store average lands within 5 percentage points of the city’s headline week-over-week move, we call it a Real move. If the gap is 5 points or more, the headline mostly came from which spots were sampled, so we tag it Basket mix. New basket means no spot carried over, so there is nothing to compare.",
  },
  {
    q: "Why can a city’s headline move differ from same-store?",
    a: "The sample rotates. When a pricier gourmet spot joins the tape or a cheap diner rolls off, the headline BPI can jump even if no menu board changed. Same-store strips that out and shows what restaurants that stayed actually charged.",
  },
  {
    q: "How is the national average calculated?",
    a: "Simple average of each city’s BPI for that week — equal weight per city with data, not population-weighted. City count can vary if a market is still collecting.",
  },
  {
    q: "What counts as a burger?",
    a: "A standard single burger entrée as listed on the menu (or the closest equivalent). Combos, sides, and tax/delivery fees stay out of the score so cities stay apples-to-apples.",
  },
  {
    q: "Is this financial advice?",
    a: "No. BPI is entertainment and information — not investment guidance. Past burger performance is not indicative of future burger results. Eat responsibly.",
  },
];

function buildAboutJsonLd(description: string): Record<string, unknown>[] {
  const base = getSiteBaseUrl();
  const pageUrl = `${base}/about`;

  const webpage = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: TITLE,
    description,
    url: pageUrl,
    isPartOf: {
      "@type": "WebSite",
      name: "Burger Price Index",
      url: base,
    },
  };

  const faqPage = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };

  const breadcrumb = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "About", path: "/about" },
  ]);

  return [webpage, faqPage, breadcrumb];
}

export default async function AboutPage() {
  const cities = await getAllCities();
  const board = boardThisWeek(cities);
  const description = aboutDescription(board.count);
  const jsonLd = buildAboutJsonLd(description);

  return (
    <div className="min-h-screen bg-paper dark:bg-grill">
      {jsonLd.map((block, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(block) }}
        />
      ))}
      <Header cities={headerCities(cities)} />
      <main className="method-paper">
        <div className="desk">
          <Breadcrumbs
            className="mb-8"
            crumbs={[
              { name: "Home", path: "/" },
              { name: "About", path: "/about" },
            ]}
          />

          <h1 className="font-headline text-3xl md:text-4xl text-ketchup dark:text-mustard mb-6">
            About the Burger Price Index
          </h1>

          <div className="mb-8">
            <ShareStrip
              shareUrl={aboutShareUrl()}
              caption={buildAboutCaption({ cityCount: board.count })}
              label="Share the methodology"
            />
          </div>

          <div className="method-layout">
            <nav aria-label="Methodology sections">
              <p className="kicker">Reference</p>
              <a href="#methodology">01 · Calculation</a>
              <a href="#same-store">02 · Same-store prices</a>
              <a href="#data-sources">03 · Data sources</a>
              <a href="#methodology-faq">04 · Questions</a>
              <a href="/data/bpi.csv" download>Download CSV ↓</a>
            </nav>
          <div className="prose prose-gray dark:prose-invert max-w-none space-y-6 text-sm md:text-base leading-relaxed text-gray-700 dark:text-gray-300">
            <h2 className="font-headline text-xl text-gray-900 dark:text-white">What is the BPI?</h2>
            <p>
              The Burger Price Index (BPI) is a weekly index that tracks the average
              cost of a burger across US cities. Think of it as the Consumer Price
              Index, but exclusively for the most important food group: burgers.
            </p>
            <p>
              We currently track <strong>{board.count} cities</strong>
              {board.names.length > 0 ? <>: {joinCityNames(board.names)}</> : null}. Don&apos;t see yours? Request it on the{" "}
              <Link href="/cities" className="text-ketchup dark:text-mustard hover:underline">
                cities page
              </Link>
              — cities with 25+ requests get added to the index.
            </p>

            <h2 id="methodology" className="font-headline text-xl text-gray-900 dark:text-white">Methodology</h2>
            <figure aria-label="Index weights" className="weights">
              <div><b>20%</b> Fast food</div><div><b>40%</b> Casual</div><div><b>40%</b> Premium</div>
            </figure>
            <p>
              Each week, we survey burger prices from 10-15 restaurants per city across
              three segments:
            </p>
            <ul className="list-disc pl-6 space-y-1">
              <li>
                <strong>Fast Food (20% weight):</strong> Chain restaurants like
                McDonald&apos;s, Five Guys, Shake Shack, Wendy&apos;s
              </li>
              <li>
                <strong>Casual/Diner (40% weight):</strong> Local spots, diners, and
                casual burger joints
              </li>
              <li>
                <strong>Premium/Gourmet (40% weight):</strong> Upscale restaurants
                with gourmet burger offerings
              </li>
            </ul>
            <p>
              The BPI is a <em>weighted average</em> of these segments. We weight
              casual and premium more heavily because they reflect the local dining
              economy, while fast-food prices are largely set nationally.
            </p>

            <h2 id="same-store" className="font-headline text-xl text-gray-900 dark:text-white">Same-Store Check</h2>
            <p>
              A city&apos;s headline week-over-week move compares this week&apos;s
              basket to last week&apos;s. The basket rotates, so part of any move can
              come from which restaurants were sampled rather than from menu prices.
            </p>
            <p>
              The same-store check isolates the menu-board part. We match
              restaurants that appear on both weeks&apos; tape, take each one&apos;s
              price change, and average them. Then we compare that number to the
              headline:
            </p>
            <ul className="list-disc pl-6 space-y-1">
              <li>
                <strong>Real move:</strong> same-store lands within 5 percentage
                points of the headline. Prices actually moved.
              </li>
              <li>
                <strong>Basket mix:</strong> the gap is 5 points or more. The sample
                moved more than the menus did.
              </li>
              <li>
                <strong>New basket:</strong> no restaurant carried over, so
                there&apos;s no same-store read that week.
              </li>
            </ul>
            <p>
              You&apos;ll see the read on the{" "}
              <Link href="/rankings#same-store-board" className="text-ketchup dark:text-mustard hover:underline">
                Same-Store Board
              </Link>
              , in Biggest Movers, in each newsletter&apos;s tape, and in the
              restaurant-by-restaurant table on every city page.
            </p>

            <h2 id="data-sources" className="font-headline text-xl text-gray-900 dark:text-white">Data Sources</h2>
            <p>
              Prices are collected from restaurant menus, delivery platforms
              (DoorDash, UberEats), and restaurant websites. We use AI-assisted
              research to compile and verify prices weekly, with human review for
              accuracy.
            </p>
            <p>
              Outlier filtering removes any prices below $1 or above $50 to prevent
              data quality issues.
            </p>
            <p>
              Want the raw tape? Download the{" "}
              <a
                href="/data/bpi.csv"
                className="text-ketchup dark:text-mustard hover:underline"
              >
                full BPI history as CSV
              </a>{" "}
              (or{" "}
              <a
                href="/data/bpi.json"
                className="text-ketchup dark:text-mustard hover:underline"
              >
                JSON
              </a>
              ): one row per city per week, free to use under{" "}
              <a
                href="https://creativecommons.org/licenses/by/4.0/"
                className="text-ketchup dark:text-mustard hover:underline"
                rel="license noopener"
                target="_blank"
              >
                CC BY 4.0
              </a>{" "}
              with credit to burgerprice.com.
            </p>

            <h2 className="font-headline text-xl text-gray-900 dark:text-white">Why Burgers?</h2>
            <p>
              The burger is America&apos;s economic barometer. Every city has them, every
              price point is represented, and they&apos;re sensitive to beef costs,
              labor markets, real estate, and consumer sentiment. Plus, tracking
              burger prices is objectively more fun than tracking treasury yields.
            </p>

            <h2 className="font-headline text-xl text-gray-900 dark:text-white">Disclaimer</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 italic">
              The Burger Price Index is for entertainment and informational purposes
              only. It is not financial advice, investment guidance, or a substitute
              for actually going out and eating a burger. Past burger performance is
              not indicative of future burger results. Eat responsibly.
            </p>
          </div>

          {/* Methodology FAQ — visitor Qs that prose alone rarely answers */}
          <section className="mt-12" aria-labelledby="methodology-faq">
            <h2
              id="methodology-faq"
              className="font-headline text-2xl text-ketchup dark:text-mustard mb-6"
            >
              Methodology FAQ
            </h2>
            <div className="space-y-4">
              {FAQ_ITEMS.map((item) => (
                <details
                  key={item.q}
                  className="group bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter px-5 py-4"
                >
                  <summary className="cursor-pointer list-none font-medium text-sm text-gray-900 dark:text-white flex items-center justify-between gap-4">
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
            <p className="mt-6 text-xs text-gray-400">
              Prefer the tape?{" "}
              <Link
                href="/rankings"
                className="text-ketchup dark:text-mustard hover:underline"
              >
                Weekly rankings
              </Link>
              {" · "}
              <Link
                href="/cities"
                className="text-ketchup dark:text-mustard hover:underline"
              >
                All cities
              </Link>
              .
            </p>
          </section>
        </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getCityBySlug, getAllCities, getAllCitySlugs } from "@/lib/data";
import {
  buildCityMetaDescription,
  buildCityMetaTitle,
  type CityMetaInput,
} from "@/lib/city-meta";
import {
  buildCityBreadcrumbJsonLd,
  buildCityFaqItems,
  buildCityPageJsonLd,
  buildFaqPageJsonLd,
  getSiteBaseUrl,
} from "@/lib/json-ld";
import { buildCityPriceListJsonLd, jsonLdScript } from "@/lib/price-list-json-ld";
import { CityProfile, type PeerCity } from "@/components/city-profile";
import { buildTierLeaderboards, cityTierStandings } from "@/lib/restaurant-utils";
import { Header } from "@/components/header";
import { cityProfileData, headerCities } from "@/lib/header-cities";
import { PrintDelayNotice } from "@/components/print-delay-notice";
import { Footer } from "@/components/footer";
import { buildRankHistoryLine, buildRankLadder } from "@/lib/rank-ladder";
import {
  buildPurchasingPowerRank,
  type PowerCity,
} from "@/lib/purchasing-power-rank";
import {
  buildInceptionReadout,
  type InceptionCity,
} from "@/lib/city-readout";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

interface CityPageProps {
  searchParams: Promise<{budget?: string}>;
  params: Promise<{ slug: string }>;
}

const loadCity = cache(getCityBySlug);
const loadCities = cache(getAllCities);

export async function generateMetadata({ params }: CityPageProps): Promise<Metadata> {
  const { slug } = await params;
  const [data, allCities] = await Promise.all([loadCity(slug), loadCities()]);
  if (!data) return { title: "City Not Found | Burger Price Index" };

  const standing = rankAmongPrinted(allCities, data.city.slug);
  const meta = cityMetaInput(data, standing);
  const sample = data.currentSnapshot;
  const title = sample?.avg_price && sample.cheapest_price
    ? "Burger Prices in "+(data.city.slug==="new-york-ny"?"New York City":data.city.name)+" | $"+sample.avg_price.toFixed(2)+" Avg, From $"+sample.cheapest_price.toFixed(2)
    : buildCityMetaTitle(meta);
  const description = sample?.avg_price
    ? "A burger in "+data.city.name+" averages an estimated $"+sample.avg_price.toFixed(2)+" across "+sample.sample_size+" listings. Compare menu items, see what $10 buys and check the weighted index of $"+sample.bpi_score.toFixed(2)+"."
    : buildCityMetaDescription(meta);
  const ogImage = `/api/og?city=${data.city.slug}`;
  const canonical = `${getSiteBaseUrl()}/cities/${data.city.slug}`;

  return {
    title: { absolute: title },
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
          alt: `${data.city.name} Burger Price Index`,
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

export async function generateStaticParams() {
  const slugs = await getAllCitySlugs();
  return slugs.map((slug) => ({ slug }));
}

export default async function CityPage({ params, searchParams }: CityPageProps) {
  const requested = Number((await searchParams).budget);
  const { slug } = await params;

  // Validate slug format
  if (!/^[a-z0-9-]+$/.test(slug)) {
    notFound();
  }

  const [cityData, allCities] = await Promise.all([loadCity(slug), loadCities()]);
  if (!cityData) {
    notFound();
  }
  const nationalAvg = calculateNationalAverage(allCities);
  const standing = rankAmongPrinted(allCities, cityData.city.slug);
  const rank = standing.rank;
  const printedCities = standing.total;
  const rankLadder = buildRankLadder(allCities, cityData.city.slug);
  const rankHistoryLine = buildRankHistoryLine(allCities, cityData.city.slug);
  const peerCities = findPeerCities(allCities, cityData.city.slug, 2);
  const tierStandings = cityTierStandings(
    buildTierLeaderboards(
      allCities
        .filter((c) => c.currentSnapshot)
        .map((c) => ({
          city: c.city,
          prices: c.currentSnapshot?.raw_prices ?? [],
        })),
    ),
    cityData.city.slug,
  );
  const webpageJsonLd = buildCityPageJsonLd(cityData, {
    rank,
    printedCities,
  });
  const breadcrumbJsonLd = buildCityBreadcrumbJsonLd({
    name: cityData.city.name,
    state: cityData.city.state,
    slug: cityData.city.slug,
  });

  const snap = cityData.currentSnapshot;
  const purchasingPowerCities = purchasingPowerBoard(allCities, cityData);
  const purchasingPowerRank = buildPurchasingPowerRank(
    purchasingPowerCities,
    cityData.city.slug,
  );
  const inceptionCities = inceptionBoard(allCities, cityData);
  const inceptionReadout = buildInceptionReadout(
    inceptionCities,
    cityData.city.slug,
  );
  const faqItems = buildCityFaqItems({
    name: cityData.city.name,
    state: cityData.city.state,
    slug: cityData.city.slug,
    bpi: snap?.bpi_score ?? null,
    changePct: snap?.change_pct ?? null,
    weekOf: snap?.week_of ?? null,
    rank,
    totalCities: printedCities,
    nationalAvg,
    cheapestRestaurant: snap?.cheapest_restaurant ?? null,
    cheapestPrice: snap?.cheapest_price ?? null,
    mostExpensiveRestaurant: snap?.most_expensive_restaurant ?? null,
    mostExpensivePrice: snap?.most_expensive_price ?? null,
    sampleSize: snap?.sample_size ?? null,
    peerCities,
    history: cityData.history,
    purchasingPowerCities,
    inceptionCities,
  });
  const faqJsonLd = buildFaqPageJsonLd(faqItems);
  const priceListJsonLd = buildCityPriceListJsonLd(
    cityData.city,
    snap?.raw_prices.filter(p=>p.source==="official-menu" && !!p.observed_at),
    getSiteBaseUrl(),
    snap?.week_of ?? null,
  );

  return (
    <div className="min-h-screen bg-paper dark:bg-grill">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(webpageJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbJsonLd) }}
      />
      {priceListJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdScript(priceListJsonLd) }}
        />
      ) : null}
      <Header cities={headerCities(allCities)} />
      <main id="main-content" tabIndex={-1}>
        <PrintDelayNotice weekOf={snap?.week_of ?? null} />
        <CityProfile
          budget={[7,10,15,20,25].includes(requested) ? requested : 10}
          data={cityProfileData(cityData)}
          nationalAvg={nationalAvg}
          rank={rank}
          totalCities={printedCities}
          peerCities={peerCities}
          tierStandings={tierStandings}
          rankLadder={rankLadder}
          rankHistoryLine={rankHistoryLine}
          purchasingPowerRankLine={purchasingPowerRank?.rankLine ?? null}
          inceptionReadout={inceptionReadout}
        />

        {/* FAQ — mirrors FAQPage JSON-LD */}
        <section className="max-w-7xl mx-auto px-6 pb-14">
          <h2 className="font-headline text-2xl text-ketchup dark:text-mustard mb-6">
            {cityData.city.name} FAQ
          </h2>
          <div className="space-y-4">
            {faqItems.map((item) => (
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
          <p className="text-xs text-gray-400 mt-6">
            Compare markets on{" "}
            <Link
              href="/cities"
              className="text-ketchup dark:text-mustard hover:underline"
            >
              All Cities
            </Link>{" "}
            or the{" "}
            <Link
              href="/rankings"
              className="text-ketchup dark:text-mustard hover:underline"
            >
              weekly rankings
            </Link>
            . Methodology on{" "}
            <Link
              href="/about"
              className="text-ketchup dark:text-mustard hover:underline"
            >
              About
            </Link>
            .
          </p>
          <p className="text-xs text-gray-400 mt-2">
            <a
              href={`/data/bpi.csv?city=${cityData.city.slug}`}
              className="text-ketchup dark:text-mustard hover:underline"
            >
              Download {cityData.city.name}&apos;s weekly BPI history (CSV)
            </a>{" "}
            · free to reuse under CC BY 4.0 with credit to burgerprice.com.
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
}


function inceptionBoard(
  cities: Awaited<ReturnType<typeof getAllCities>>,
  cityData: Awaited<ReturnType<typeof getAllCities>>[number],
): InceptionCity[] {
  const board: InceptionCity[] = cities.map((c) => ({
    slug: c.city.slug,
    name: c.city.name,
    history: c.history,
  }));
  const subject: InceptionCity = {
    slug: cityData.city.slug,
    name: cityData.city.name,
    history: cityData.history,
  };
  const index = board.findIndex((c) => c.slug === subject.slug);
  if (index === -1) board.push(subject);
  else board[index] = subject;
  return board;
}

function purchasingPowerBoard(
  cities: Awaited<ReturnType<typeof getAllCities>>,
  cityData: Awaited<ReturnType<typeof getAllCities>>[number],
): PowerCity[] {
  const board: PowerCity[] = cities.map((c) => ({
    slug: c.city.slug,
    name: c.city.name,
    bpi: c.currentSnapshot?.bpi_score ?? null,
    weekOf: c.currentSnapshot?.week_of ?? null,
  }));
  const subject: PowerCity = {
    slug: cityData.city.slug,
    name: cityData.city.name,
    bpi: cityData.currentSnapshot?.bpi_score ?? null,
    weekOf: cityData.currentSnapshot?.week_of ?? null,
  };
  const index = board.findIndex((c) => c.slug === subject.slug);
  if (index === -1) board.push(subject);
  else board[index] = subject;
  return board;
}

function findPeerCities(
  cities: Awaited<ReturnType<typeof getAllCities>>,
  slug: string,
  limit = 2,
): PeerCity[] {
  const currentBpi = cities.find((c) => c.city.slug === slug)?.currentSnapshot
    ?.bpi_score;
  if (currentBpi == null) return [];

  return cities
    .filter(
      (c) =>
        c.city.slug !== slug &&
        c.currentSnapshot?.bpi_score != null,
    )
    .sort(
      (a, b) =>
        Math.abs((a.currentSnapshot?.bpi_score ?? 0) - currentBpi) -
        Math.abs((b.currentSnapshot?.bpi_score ?? 0) - currentBpi),
    )
    .slice(0, limit)
    .map((c) => ({
      name: c.city.name,
      state: c.city.state,
      slug: c.city.slug,
      bpi: c.currentSnapshot!.bpi_score,
    }));
}

function calculateNationalAverage(cities: Awaited<ReturnType<typeof getAllCities>>): number | null {
  const scores = cities
    .map((c) => c.currentSnapshot?.bpi_score)
    .filter((s): s is number => s != null);
  if (scores.length === 0) return null;
  return Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100;
}

function rankAmongPrinted(
  cities: Awaited<ReturnType<typeof getAllCities>>,
  slug: string,
): { rank: number; total: number } {
  const ranked = cities
    .filter((c) => c.currentSnapshot)
    .sort(
      (a, b) =>
        (b.currentSnapshot?.bpi_score ?? 0) - (a.currentSnapshot?.bpi_score ?? 0),
    );
  return {
    rank: ranked.findIndex((c) => c.city.slug === slug) + 1,
    total: ranked.length,
  };
}

function cityMetaInput(
  data: NonNullable<Awaited<ReturnType<typeof getCityBySlug>>>,
  standing: { rank: number; total: number },
): CityMetaInput {
  const snap = data.currentSnapshot;
  return {
    name: data.city.name,
    slug: data.city.slug,
    bpi: snap?.bpi_score ?? null,
    changePct: snap?.change_pct ?? null,
    weekOf: snap?.week_of ?? null,
    cheapestPrice: snap?.cheapest_price ?? null,
    cheapestRestaurant: snap?.cheapest_restaurant || null,
    rank: standing.rank,
    printedCities: standing.total,
  };
}

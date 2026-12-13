import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { chainBySlug } from "@/lib/chain-items";
import {
  buildChainJsonLd,
  chainDescription,
  chainFaqItems,
  chainTitle,
} from "@/lib/chain-prices";
import { getSiteBaseUrl } from "@/lib/json-ld";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { PrintDelayNotice } from "@/components/print-delay-notice";
import { ChainPriceView } from "@/components/chain-price-view";
import { loadChainPageData } from "../loader";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

interface ChainPageProps {
  params: Promise<{ chain: string }>;
}

async function load(slug: string) {
  const chain = chainBySlug(slug);
  if (!chain) return null;
  const data = await loadChainPageData();
  const summary = data.summaries.find((s) => s.chain.slug === chain.slug);
  return summary ? { data, summary } : null;
}

export async function generateMetadata({
  params,
}: ChainPageProps): Promise<Metadata> {
  const { chain } = await params;
  const loaded = await load(chain);
  if (!loaded) {
    return {
      title: "Chain Prices | Burger Price Index",
      robots: { index: false, follow: true },
    };
  }
  const { summary } = loaded;
  const title = chainTitle(summary);
  const description = chainDescription(summary);
  const canonical = `${getSiteBaseUrl()}/prices/${summary.chain.slug}`;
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

export default async function ChainPricePage({ params }: ChainPageProps) {
  const { chain } = await params;
  const loaded = await load(chain);
  if (!loaded) notFound();
  const { data, summary } = loaded;

  const faqItems = chainFaqItems(summary);
  const jsonLd = buildChainJsonLd(summary, faqItems);

  return (
    <div className="min-h-screen bg-paper dark:bg-grill">
      {jsonLd.map((block, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(block) }}
        />
      ))}
      <Header cities={data.header} />
      <PrintDelayNotice weekOf={summary.weekOf} />
      <ChainPriceView
        summary={summary}
        faqItems={faqItems}
        others={data.summaries.filter(
          (s) => s.chain.slug !== summary.chain.slug,
        )}
      />
      <Footer />
    </div>
  );
}

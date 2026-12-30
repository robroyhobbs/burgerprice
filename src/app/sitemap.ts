import {markets} from "@/lib/research";
import {monthly} from "@/lib/monthly";
import type { MetadataRoute } from "next";
import { getAllCities, getAllCitySlugs } from "@/lib/data";
import { CHAINS } from "@/lib/chain-items";
import { buildChainSummaries } from "@/lib/chain-prices";
import { getAllNewsletters } from "@/lib/newsletter-data";

const DEFAULT_BASE = "https://burgerprice.com";

function getBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_BASE_URL || DEFAULT_BASE).replace(/\/$/, "");
}

export const dynamic = "force-dynamic";
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getBaseUrl();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    ...["history","press","monthly","widgets"].map(path=>({url:base+"/"+path,changeFrequency:"weekly" as const,priority:0.8})),
    {url: base+"/burger-inflation",changeFrequency:"weekly",priority:0.9},
    {
      url: `${base}/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${base}/cities`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${base}/rankings`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${base}/about`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${base}/newsletter`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.7,
    },
  ];

  let cityRoutes: MetadataRoute.Sitemap = [];
  try {
    const slugs = await getAllCitySlugs();
    cityRoutes = slugs.map((slug) => ({
      url: `${base}/cities/${slug}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    }));
  } catch {
    // Keep static routes if DB is briefly unavailable at build/request time.
  }

  let newsletterRoutes: MetadataRoute.Sitemap = [];
  try {
    // Only the latest edition is indexable; archived issues are noindex
    // (see app/newsletter/[week_of]/page.tsx), so keep them out of the sitemap.
    // getAllNewsletters() is ordered by week_of DESC.
    const editions = (await getAllNewsletters()).slice(0, 1);
    newsletterRoutes = editions.map((edition) => ({
      url: `${base}/newsletter/${edition.week_of}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.4,
    }));
  } catch {
    // Newsletter archive is optional for discovery.
  }

  // Chain price pages exist only for chains with a publishable week, the same
  // test the pages use, so the sitemap never lists a URL that would 404.
  let chainRoutes: MetadataRoute.Sitemap = [];
  try {
    const cities = await getAllCities();
    staticRoutes.push(...monthly(markets(cities)).map(r=>({url:base+"/monthly/"+r.month,changeFrequency:"monthly" as const,priority:0.7})));
    const summaries = buildChainSummaries(
      CHAINS,
      cities.map((c) => ({ city: c.city, history: c.history })),
    );
    if (summaries.length > 0) {
      chainRoutes = [
        {
          url: `${base}/prices`,
          lastModified: now,
          changeFrequency: "weekly" as const,
          priority: 0.8,
        },
        ...summaries.map((s) => ({
          url: `${base}/prices/${s.chain.slug}`,
          lastModified: now,
          changeFrequency: "weekly" as const,
          priority: 0.8,
        })),
      ];
    }
  } catch {
    // Chain pages are optional for discovery.
  }

  return [...staticRoutes, ...chainRoutes, ...cityRoutes, ...newsletterRoutes];
}

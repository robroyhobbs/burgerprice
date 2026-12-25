import type { MetadataRoute } from "next";

const DEFAULT_BASE = "https://burgerprice.com";

function getBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_BASE_URL || DEFAULT_BASE).replace(/\/$/, "");
}

export default function robots(): MetadataRoute.Robots {
  const base = getBaseUrl();
  return {
    rules: [
      {
        userAgent: "*",
        // Share cards live at /api/og. X's crawler obeys robots.txt, so a blanket
        // /api/ disallow strips the image from every burgerprice.com link on X.
        allow: ["/", "/api/og"],
        disallow: ["/api/"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base.replace(/^https?:\/\//, ""),
  };
}
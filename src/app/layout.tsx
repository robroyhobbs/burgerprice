import type { Metadata } from "next";
import {
  Space_Grotesk,
  JetBrains_Mono,
  Plus_Jakarta_Sans,
} from "next/font/google";
import "@/styles/globals.css";
import "@/styles/edition.css";
import { GoogleAnalytics } from "@/components/google-analytics";
import { GA_MEASUREMENT_ID } from "@/lib/analytics";
import { ThemeProvider } from "@/components/theme-provider";
import {
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
} from "@/lib/json-ld";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-headline",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://burgerprice.com";

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: "Burger Price Index | The Financial Index for Burger Lovers",
  description:
    "Track burger prices across US cities with the BPI. Weekly national index, city showdowns, market reports, and the Burger of the Week.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Burger Price Index",
    description:
      "The Bloomberg Terminal of burgers. Live national BPI across US cities — updated weekly.",
    url: "/",
    siteName: "Burger Price Index",
    type: "website",
    images: [
      {
        url: "/api/og",
        width: 1200,
        height: 630,
        alt: "Burger Price Index — national BPI share card",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Burger Price Index",
    description:
      "The Bloomberg Terminal of burgers. Live national BPI across US cities — updated weekly.",
    images: ["/api/og"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const organizationJsonLd = buildOrganizationJsonLd();
  const webSiteJsonLd = buildWebSiteJsonLd();

  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${jetbrainsMono.variable} ${jakarta.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link
          rel="alternate"
          type="application/rss+xml"
          title="Burger Price Index — Weekly Newsletter"
          href={`${baseUrl}/feed.xml`}
        />
      </head>
      <body className="antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationJsonLd),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(webSiteJsonLd),
          }}
        />
        <ThemeProvider>{children}</ThemeProvider>
        {GA_MEASUREMENT_ID ? (
          <GoogleAnalytics measurementId={GA_MEASUREMENT_ID} />
        ) : null}
      </body>
    </html>
  );
}

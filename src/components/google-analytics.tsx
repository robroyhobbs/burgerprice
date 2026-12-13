"use client";

import Script from "next/script";
import { useEffect } from "react";
import { trackFromLinkData } from "@/lib/analytics";

/**
 * Loads GA4 (gtag.js) after the page is interactive and reports clicks on
 * links marked with trackedLinkProps(). Page views, including client-side
 * navigations, come from GA4 enhanced measurement.
 */
export function GoogleAnalytics({ measurementId }: { measurementId: string }) {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      const link = target.closest<HTMLAnchorElement>("a[data-ga-event]");
      if (!link) return;
      trackFromLinkData(link.dataset, link.href);
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`}
        strategy="afterInteractive"
      />
      <Script id="ga4-init" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config','${measurementId}');`}
      </Script>
    </>
  );
}

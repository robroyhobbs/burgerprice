// Google Analytics 4 helpers. Safe to import from server or client code:
// every call is a no-op until gtag has loaded in the browser.

const MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{4,20}$/;

/** Returns a clean GA4 Measurement ID, or null when unset or malformed. */
export function normalizeMeasurementId(raw: string | undefined | null): string | null {
  const id = (raw ?? "").trim().toUpperCase();
  return MEASUREMENT_ID_PATTERN.test(id) ? id : null;
}

/** Inlined at build time (Docker build arg). Null leaves analytics off. */
export const GA_MEASUREMENT_ID = normalizeMeasurementId(
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID,
);

export type AnalyticsParams = Record<string, string | number | boolean | undefined>;

type Gtag = (command: "event", name: string, params?: AnalyticsParams) => void;

function getGtag(): Gtag | null {
  if (typeof window === "undefined") return null;
  const g = (window as unknown as { gtag?: Gtag }).gtag;
  return typeof g === "function" ? g : null;
}

/** Sends a GA4 event. Returns true when gtag accepted it. */
export function trackEvent(name: string, params: AnalyticsParams = {}): boolean {
  const gtag = getGtag();
  if (!gtag) return false;
  const clean: AnalyticsParams = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") clean[k] = v;
  }
  try {
    gtag("event", name, clean);
    return true;
  } catch {
    return false;
  }
}

export function trackOutboundClick(city: string, restaurant: string, url?: string): boolean {
  return trackEvent("outbound_click", { city, restaurant, link_url: url });
}

export function trackNewsletterSignup(source: string): boolean {
  return trackEvent("newsletter_signup", { source });
}

/** Ready for the upcoming "Get directions" links. */
export function trackDirectionsClick(city: string, restaurant: string): boolean {
  return trackEvent("directions_click", { city, restaurant });
}

export type TrackedLinkEvent = "outbound_click" | "directions_click";

/**
 * Data attributes for a link the global click listener reports, so server
 * components can be tracked without becoming client components.
 */
export function trackedLinkProps(
  event: TrackedLinkEvent,
  city: string,
  restaurant: string,
): Record<"data-ga-event" | "data-ga-city" | "data-ga-restaurant", string> {
  return {
    "data-ga-event": event,
    "data-ga-city": city,
    "data-ga-restaurant": restaurant,
  };
}

/** Reads the attributes trackedLinkProps set and sends the matching event. */
export function trackFromLinkData(
  data: { gaEvent?: string; gaCity?: string; gaRestaurant?: string },
  url?: string,
): boolean {
  const city = data.gaCity ?? "";
  const restaurant = data.gaRestaurant ?? "";
  if (data.gaEvent === "outbound_click") return trackOutboundClick(city, restaurant, url);
  if (data.gaEvent === "directions_click") return trackDirectionsClick(city, restaurant);
  return false;
}

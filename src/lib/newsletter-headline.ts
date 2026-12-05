/**
 * Drop a leading newsletter brand prefix so a surface that adds
 * "BPI Weekly" next to the headline shows the brand once.
 *
 * Matches a leading "BPI Weekly" or "BPI Weekly Newsletter" followed by
 * ":", "—", "–", "-", or "·". Case-insensitive; whitespace around the
 * prefix is ignored. If stripping would leave the headline empty, the
 * original string is returned unchanged.
 */
const BRAND_PREFIX =
  /^bpi\s+weekly(?:\s+newsletter)?\s*[:—–·-]\s*/i;

export function stripNewsletterBrandPrefix(headline: string): string {
  const trimmed = headline.trim();
  if (!BRAND_PREFIX.test(trimmed)) return headline;
  const stripped = trimmed.replace(BRAND_PREFIX, "").trim();
  return stripped ? stripped : headline;
}

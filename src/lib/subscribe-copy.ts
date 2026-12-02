/** Shown when NEWSLETTER_SEND_ENABLED is on and a confirm email can go out. */
export const SUBSCRIBE_SUCCESS_WHEN_SENDING =
  "You're on the list. Watch your inbox for a quick confirm link before the first Monday print.";

/**
 * Shown while sending is off. The row is stored; the confirm link waits until
 * mail is actually turned on, so the copy must not say the inbox already has it.
 */
export const SUBSCRIBE_SUCCESS_WHEN_HELD =
  "You're on the list. We'll email you a confirm link before your first Monday print.";

export function subscribeSuccessMessage(sendEnabled: boolean): string {
  return sendEnabled
    ? SUBSCRIBE_SUCCESS_WHEN_SENDING
    : SUBSCRIBE_SUCCESS_WHEN_HELD;
}

/**
 * Placement tag stored on newsletter_subscribers.source.
 * Allows letters, digits, and the separators used by city/issue sources.
 * Anything else is dropped; empty input falls back to "web".
 */
export function cleanSubscribeSource(raw: unknown): string {
  if (typeof raw !== "string") return "web";
  const s = raw.trim().toLowerCase().replace(/[^a-z0-9:_/-]/g, "").slice(0, 64);
  return s || "web";
}

export function citySubscribeSource(slug: string): string {
  return `city:${slug}`;
}

export function issueSubscribeSource(weekOf: string): string {
  return `issue:${String(weekOf).slice(0, 10)}`;
}

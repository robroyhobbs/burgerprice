import { confirmByToken } from "./subscribers";

export const CONFIRM_BUTTON_LABEL = "Confirm subscription";

export type ConfirmGetState =
  | { view: "prompt"; token: string; button: typeof CONFIRM_BUTTON_LABEL }
  | { view: "done" }
  | { view: "failed"; reason: "invalid" | "error" };

/**
 * GET /confirm never activates a subscription. A token only chooses the button
 * page, so a link scanner that prefetches the old confirm URL cannot opt anyone in.
 * `done` is set by the POST handler after it actually activates.
 */
export function confirmGetState(query: {
  token?: string | null;
  done?: string | null;
}): ConfirmGetState {
  if (query.done === "1") return { view: "done" };
  if (query.done === "error") return { view: "failed", reason: "error" };
  if (query.done === "0") return { view: "failed", reason: "invalid" };
  const token = (query.token ?? "").trim();
  if (!token) return { view: "failed", reason: "invalid" };
  return { view: "prompt", token, button: CONFIRM_BUTTON_LABEL };
}

/** POST activates. Returns the address when the token matches a pending or active row. */
export async function confirmPost(
  token: string,
  confirm: (token: string) => Promise<string | null> = confirmByToken,
): Promise<{ activated: boolean; email: string | null }> {
  const email = await confirm(token);
  return { activated: email !== null, email };
}

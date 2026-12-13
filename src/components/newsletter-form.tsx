"use client";

import { useId, useState } from "react";
import { trackNewsletterSignup } from "@/lib/analytics";

const COMPACT_PITCH =
  "Get the Monday print in your inbox. Free, one email a week.";

const CONFIRM_HINT = "Confirm from your inbox, then the print lands Mondays.";

type FormStatus = "idle" | "loading" | "success" | "error";

export function NewsletterForm({
  source = "home",
  variant = "banner",
  tone = "paper",
  className,
}: {
  source?: string;
  /** Banner is the homepage block. Compact is one row: pitch, email, Subscribe. */
  variant?: "banner" | "compact";
  /** Compact only. Terminal matches the newsletter pages. */
  tone?: "paper" | "terminal";
  className?: string;
} = {}) {
  const inputId = useId();
  const pitchId = useId();
  const statusId = useId();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<FormStatus>("idle");
  const [message, setMessage] = useState("");
  const [showConfirmHint, setShowConfirmHint] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !email.includes("@") || !email.includes(".")) {
      setStatus("error");
      setMessage("Please enter a valid email address.");
      setShowConfirmHint(false);
      return;
    }
    setStatus("loading");
    trackNewsletterSignup(source);
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatus("success");
        setMessage(data.message || "You're in!");
        setShowConfirmHint(
          data.result !== "already_subscribed" && Boolean(data.sending),
        );
        setEmail("");
      } else {
        setStatus("error");
        setMessage(data.error || "Something went wrong.");
        setShowConfirmHint(false);
      }
    } catch {
      setStatus("error");
      setMessage("Network error. Please try again.");
      setShowConfirmHint(false);
    }
  };

  const onEmailChange = (value: string) => {
    setEmail(value);
    if (status === "error" || status === "success") {
      setStatus("idle");
      setMessage("");
      setShowConfirmHint(false);
    }
  };

  if (variant === "compact") {
    const terminal = tone === "terminal";
    const sectionClass = className ?? "mb-8";
    const cardClass = terminal
      ? "bg-[#0d0d1a] border border-[#1a3a1a] rounded-2xl px-5 py-4"
      : "bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter px-5 py-4";
    const pitchClass = terminal
      ? "text-sm text-gray-300 leading-snug sm:max-w-[16rem] md:max-w-xs"
      : "text-sm text-gray-600 dark:text-gray-300 leading-snug sm:max-w-[16rem] md:max-w-xs";
    const inputClass = terminal
      ? "min-w-0 flex-1 px-4 py-2.5 rounded-xl text-sm bg-[#080810] border border-[#1a3a1a] text-gray-200 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-green-500/60"
      : "min-w-0 flex-1 px-4 py-2.5 rounded-xl text-sm bg-white dark:bg-grill text-gray-900 dark:text-white placeholder:text-gray-400 border border-gray-200 dark:border-grill-lighter focus:outline-none focus:ring-2 focus:ring-mustard";
    const buttonClass = terminal
      ? "min-w-[7.25rem] shrink-0 px-3 sm:px-4 py-2.5 rounded-xl text-sm font-bold text-center bg-green-500 hover:bg-green-400 text-[#080810] transition-colors disabled:opacity-60"
      : "min-w-[7.25rem] shrink-0 px-3 sm:px-4 py-2.5 rounded-xl text-sm font-bold text-center bg-mustard hover:bg-mustard-light text-grill transition-colors disabled:opacity-60";
    const statusClass =
      status === "error"
        ? terminal
          ? "text-red-400"
          : "text-negative dark:text-red-400"
        : terminal
          ? "text-green-400"
          : "text-lettuce dark:text-lettuce-light";

    return (
      <section aria-label="Newsletter signup" className={sectionClass}>
        <div className={cardClass}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <p id={pitchId} className={pitchClass}>
              {COMPACT_PITCH}
            </p>
            <form
              onSubmit={handleSubmit}
              className="flex min-w-0 flex-1 items-center gap-2"
              aria-busy={status === "loading" ? true : undefined}
            >
              <label htmlFor={inputId} className="sr-only">
                Email address
              </label>
              <input
                id={inputId}
                type="email"
                name="email"
                autoComplete="email"
                value={email}
                onChange={(e) => onEmailChange(e.target.value)}
                placeholder="your@email.com"
                className={inputClass}
                required
                disabled={status === "loading"}
                aria-invalid={status === "error" ? true : undefined}
                aria-describedby={`${pitchId} ${statusId}`}
              />
              <button
                type="submit"
                disabled={status === "loading"}
                className={buttonClass}
              >
                {status === "loading" ? "..." : "Subscribe"}
              </button>
            </form>
          </div>
          {/* One reserved line so a short status does not move the blocks below. */}
          <p
            id={statusId}
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className={`mt-2 min-h-5 text-sm leading-5 ${statusClass}`}
          >
            {status === "success" || status === "error" ? message : ""}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Newsletter signup" className="max-w-7xl mx-auto px-6 py-10">
      <div className="relative overflow-hidden bg-gradient-to-br from-ketchup via-ketchup-light to-ketchup rounded-3xl p-10 md:p-14">
        {/* Background decoration */}
        <div className="absolute inset-0 opacity-5">
          <div className="absolute top-6 right-12 text-[140px] rotate-12">🍔</div>
          <div className="absolute bottom-6 left-12 text-[100px] -rotate-12">🍔</div>
        </div>

        <div className="relative text-center">
          <div className="inline-flex items-center gap-2 bg-white/10 rounded-full px-5 py-2 mb-6">
            <span className="text-base">📧</span>
            <span className="text-xs uppercase tracking-widest text-white/80 font-medium">
              Every Monday
            </span>
          </div>

          <h2 className="font-headline text-3xl md:text-4xl text-white mb-4">
            Get the Weekly BPI Report
          </h2>
          <p className="text-base text-white/70 mb-10 max-w-lg mx-auto leading-relaxed">
            Fresh price data, market analysis, and the Burger of the Week &mdash;
            delivered before your Monday lunch order.
          </p>

          {status !== "success" ? (
            <form
              onSubmit={handleSubmit}
              className="flex flex-col sm:flex-row gap-4 max-w-lg mx-auto"
              aria-busy={status === "loading" ? true : undefined}
            >
              <label htmlFor={inputId} className="sr-only">
                Email address
              </label>
              <input
                id={inputId}
                type="email"
                name="email"
                autoComplete="email"
                value={email}
                onChange={(e) => onEmailChange(e.target.value)}
                placeholder="your@email.com"
                className="flex-1 px-5 py-4 rounded-2xl text-base bg-white/95 dark:bg-grill text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-mustard shadow-lg"
                required
                disabled={status === "loading"}
                aria-invalid={status === "error" ? true : undefined}
                aria-describedby={statusId}
              />
              <button
                type="submit"
                disabled={status === "loading"}
                className="px-8 py-4 bg-mustard hover:bg-mustard-light text-grill font-bold text-base rounded-2xl transition-all disabled:opacity-60 shadow-lg hover:shadow-xl hover:-translate-y-0.5"
              >
                {status === "loading" ? "..." : "Subscribe"}
              </button>
            </form>
          ) : null}

          <div
            id={statusId}
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className={
              status === "success" ? "" : "text-base text-white/80 mt-4 min-h-6"
            }
          >
            {status === "success" ? (
              <div className="bg-white/15 backdrop-blur rounded-2xl p-8 max-w-sm mx-auto border border-white/10">
                <span className="text-3xl block mb-2" aria-hidden="true">
                  🎉
                </span>
                <p className="text-white font-semibold text-base">{message}</p>
                {showConfirmHint ? (
                  <p className="text-white/60 text-sm mt-2">{CONFIRM_HINT}</p>
                ) : null}
              </div>
            ) : status === "error" ? (
              message
            ) : null}
          </div>

          <p className="text-xs text-white/30 mt-6">
            Free forever. Unsubscribe anytime. No spam, just burgers.
          </p>
        </div>
      </div>
    </section>
  );
}

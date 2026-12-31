import { Header } from "@/components/header";
import Link from "next/link";
import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { CONFIRM_BUTTON_LABEL, confirmGetState } from "@/lib/confirm-flow";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Confirm subscription | Burger Price Index",
  robots: { index: false, follow: false },
  alternates: { canonical: "/confirm" },
};

type Props = { searchParams: Promise<{ token?: string; done?: string }> };

export default async function ConfirmPage({ searchParams }: Props) {
  const query = await searchParams;
  const state = confirmGetState(query);

  let body: React.ReactNode;
  if (state.view === "done") {
    body = (
      <>
        <h1 className="font-headline text-2xl mb-3">You&apos;re on the tape.</h1>
        <p className="text-gray-600 dark:text-gray-300">
          The weekly Burger Price Index lands in your inbox every Monday, with the national
          print, the movers, and the Burger of the Week.
        </p>
      </>
    );
  } else if (state.view === "prompt") {
    body = (
      <>
        <h1 className="font-headline text-2xl mb-3">{CONFIRM_BUTTON_LABEL}</h1>
        <p className="text-gray-600 dark:text-gray-300 mb-6">
          Scanners open links. People press buttons. Press this and the Monday print starts.
        </p>
        <form method="post" action="/api/confirm">
          <input type="hidden" name="token" value={state.token} />
          <button
            type="submit"
            className="px-6 py-3 rounded-2xl bg-ketchup text-white font-semibold hover:opacity-90"
          >
            {CONFIRM_BUTTON_LABEL}
          </button>
        </form>
      </>
    );
  } else {
    body = (
      <>
        <h1 className="font-headline text-2xl mb-3">
          {state.reason === "error" ? "Something went sideways." : "That link didn't work."}
        </h1>
        <p className="text-gray-600 dark:text-gray-300">
          {state.reason === "error"
            ? "Please try the link again in a minute."
            : "It may have expired or already been used. You can sign up again from the homepage."}
        </p>
      </>
    );
  }

  return (
    <>
      <Header cities={[]} />
      <main id="main-content" tabIndex={-1} className="min-h-[60vh] flex items-center justify-center px-6 py-20">
        <div className="max-w-md w-full rounded-3xl border border-gray-200 dark:border-grill-lighter bg-white dark:bg-grill-light p-10 text-center shadow-sm">
          <p className="font-mono text-xs tracking-widest text-ketchup mb-4">BPI · NEWSLETTER</p>
          {body}
          <p className="mt-8 text-sm">
            <Link href="/" className="underline decoration-dotted text-gray-500 hover:text-ketchup">
              Back to the terminal
            </Link>
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}

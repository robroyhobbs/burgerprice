import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import {
  COLLECTION_START_WEEK,
  chainAnswer,
  cityLabel,
  formatChange,
  formatWeek,
  money,
  type ChainChange,
  type ChainSummary,
  type ChainTrendPoint,
} from "@/lib/chain-prices";
import type { FaqItem } from "@/lib/json-ld";

function changeClass(pct: number | null): string {
  if (pct == null || pct === 0) return "text-gray-400";
  return pct > 0
    ? "text-negative dark:text-red-400"
    : "text-lettuce dark:text-lettuce-light";
}

function arrow(pct: number | null): string {
  if (pct == null || pct === 0) return "—";
  return pct > 0 ? "▲" : "▼";
}

function Tile({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note?: string;
  tone?: string;
}) {
  return (
    <div className="bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter p-5">
      <p className="text-[10px] uppercase tracking-widest text-gray-400 font-medium mb-2">
        {label}
      </p>
      <p
        className={`bpi-number text-2xl md:text-3xl font-bold ${tone ?? "text-gray-900 dark:text-white"}`}
      >
        {value}
      </p>
      {note ? (
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{note}</p>
      ) : null}
    </div>
  );
}

function ChangeLine({
  label,
  change,
}: {
  label: string;
  change: ChainChange | null;
}) {
  if (!change) return null;
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-2 py-2 border-b border-gray-100 dark:border-grill-lighter last:border-b-0">
      <span className="text-sm text-gray-600 dark:text-gray-300">
        {label}{" "}
        <span className="text-xs text-gray-400">
          ({money(change.fromAvg)} → {money(change.toAvg)}, {change.cities}{" "}
          cities)
        </span>
      </span>
      <span className={`bpi-number text-sm font-bold ${changeClass(change.pct)}`}>
        {arrow(change.pct)} {formatChange(change.pct)}
      </span>
    </li>
  );
}

const CHART_W = 640;
const CHART_H = 150;

function TrendChart({
  points,
  label,
}: {
  points: readonly ChainTrendPoint[];
  label: string;
}) {
  if (points.length < 2) return null;
  const pad = { t: 14, r: 12, b: 22, l: 12 };
  const w = CHART_W - pad.l - pad.r;
  const h = CHART_H - pad.t - pad.b;
  const values = points.map((p) => p.avg);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const xy = points.map((p, i) => ({
    x: pad.l + (i / (points.length - 1)) * w,
    y: pad.t + h - ((p.avg - min) / range) * h,
    p,
  }));
  const path = xy.map((q, i) => `${i === 0 ? "M" : "L"}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(" ");
  const first = points[0];
  const last = points[points.length - 1];
  return (
    <svg
      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
      className="w-full h-auto text-ketchup dark:text-mustard"
      role="img"
      aria-label={`${label} national average by week, ${money(first.avg)} on ${formatWeek(first.week)} to ${money(last.avg)} on ${formatWeek(last.week)}`}
    >
      <path d={path} fill="none" stroke="currentColor" strokeWidth="2" />
      {xy.map((q) => (
        <circle key={q.p.week} cx={q.x} cy={q.y} r="3" fill="currentColor">
          <title>
            {`${formatWeek(q.p.week)}: ${money(q.p.avg)} (${q.p.cities} cities)`}
          </title>
        </circle>
      ))}
      <text x={pad.l} y={CHART_H - 6} fontSize="11" className="fill-gray-400">
        {formatWeek(first.week)}
      </text>
      <text
        x={CHART_W - pad.r}
        y={CHART_H - 6}
        fontSize="11"
        textAnchor="end"
        className="fill-gray-400"
      >
        {formatWeek(last.week)}
      </text>
      <text x={pad.l} y={10} fontSize="11" className="fill-gray-400">
        {money(max)}
      </text>
      <text x={CHART_W - pad.r} y={10} fontSize="11" textAnchor="end" className="fill-gray-400">
        low {money(min)}
      </text>
    </svg>
  );
}

interface ChainPriceViewProps {
  summary: ChainSummary;
  faqItems: readonly FaqItem[];
  /** Other chain pages to cross-link. */
  others: readonly ChainSummary[];
}

export function ChainPriceView({
  summary: s,
  faqItems,
  others,
}: ChainPriceViewProps) {
  const { label, chain: brand } = s.chain;
  const recent = s.trend.slice(-6).reverse();
  const hasSource = s.rows.some((r) => r.source);
  const wowPct = s.wow?.pct ?? null;

  return (
    <main id="main-content" tabIndex={-1} className="prices-paper">
      <section className="max-w-7xl mx-auto px-6 pt-10 pb-4">
        <Breadcrumbs
          className="mb-4"
          crumbs={[
            { name: "Home", path: "/" },
            { name: "Chain Prices", path: "/prices" },
            { name: label, path: `/prices/${s.chain.slug}` },
          ]}
        />
        <p className="text-xs uppercase tracking-widest text-gray-400 font-medium mb-3">
          Chain tape · {brand} · Week of {formatWeek(s.weekOf)}
        </p>
        <h1 className="font-headline text-3xl md:text-5xl text-ketchup dark:text-mustard mb-3">
          {label} Price by City
        </h1>

        <p className="text-gray-600 dark:text-gray-300 max-w-3xl mb-2 leading-relaxed">
          {chainAnswer(s)}
          {s.chain.slug==="big-mac" && <> The Big Mac comes in under $6 in {s.rows.filter(r=>r.price<6).length} of {s.cityCount} cities.</>}
        </p>
        <p className="text-gray-500 dark:text-gray-400 max-w-3xl mb-8 text-sm">
          Estimates vary by location. {s.chain.blurb}{" "}<Link className="underline" href="/prices#compare">Compare Big Mac and ShackBurger prices by city →</Link>
        </p>

        <div className="metrics grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Tile
            label={`Average · ${s.cityCount} cities`}
            value={money(s.average)}
            note={`Range ${money(s.low)}–${money(s.high)}`}
          />
          <Tile
            label="Cheapest"
            value={money(s.low)}
            note={s.lowCities.map((c) => cityLabel(c)).join(" · ")}
          />
          <Tile
            label="Priciest"
            value={money(s.high)}
            note={s.highCities.map((c) => cityLabel(c)).join(" · ")}
          />
          <Tile
            label="Week over week"
            value={wowPct == null ? "n/a" : `${arrow(wowPct)} ${formatChange(wowPct)}`}
            note={
              s.wow
                ? `Same ${s.wow.cities} cities as ${formatWeek(s.wow.fromWeek)}`
                : "Needs two prints"
            }
            tone={changeClass(wowPct)}
          />
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-6 py-8">
        <h2 className="font-headline text-2xl text-ketchup dark:text-mustard mb-1">
          {label} price in every city
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
          Cheapest first. Click a city for its full restaurant tape.
        </p>
        <div className="bg-white dark:bg-grill-light rounded-3xl border border-gray-200 dark:border-grill-lighter overflow-x-auto">
          <table className="w-full text-left">
            <caption className="sr-only">
              {label} price by city, week of {formatWeek(s.weekOf)}
            </caption>
            <thead>
              <tr className="border-b border-gray-100 dark:border-grill-lighter text-[10px] uppercase tracking-widest text-gray-400 font-medium">
                <th scope="col" className="px-6 py-3">City</th>
                <th scope="col" className="px-3 py-3 text-right">Price</th>
                <th scope="col" className="px-3 py-3 text-right">vs avg</th>
                <th scope="col" className="px-3 py-3 text-right">WoW</th>
                {hasSource ? (
                  <th scope="col" className="px-6 py-3 text-right">Source</th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {s.rows.map((r) => {
                const diff = Math.round((r.price - s.average) * 100) / 100;
                return (
                  <tr
                    key={r.slug}
                    className="border-b border-gray-50 dark:border-grill-lighter/50 last:border-b-0"
                  >
                    <th scope="row" className="px-6 py-3 font-medium">
                      <Link
                        href={`/cities/${r.slug}`}
                        className="text-gray-900 dark:text-white hover:text-ketchup dark:hover:text-mustard transition-colors"
                      >
                        {cityLabel(r)}
                      </Link>
                    </th>
                    <td className="px-3 py-3 text-right bpi-number font-bold text-gray-900 dark:text-white">
                      {money(r.price)}<span className="price-line" aria-hidden><i style={{width:(r.price/Math.max(1,s.high)*100)+"%"}}/></span>
                    </td>
                    <td className="px-3 py-3 text-right bpi-number text-sm text-gray-500 dark:text-gray-400">
                      {diff === 0 ? "—" : `${diff > 0 ? "+" : "-"}$${Math.abs(diff).toFixed(2)}`}
                    </td>
                    <td className={`px-3 py-3 text-right bpi-number text-sm font-bold ${changeClass(r.changePct)}`}>
                      {r.changePct == null ? "—" : formatChange(r.changePct)}
                    </td>
                    {hasSource ? (
                      <td className="px-6 py-3 text-right text-xs text-gray-400">
                        {r.source === "Menu checked" ? r.source : "Estimate"}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-gray-400 mt-3">
          Estimates cover the burger alone. Taxes, local promotions and delivery charges may affect checkout.
        </p>
      </section>

      <section className="max-w-7xl mx-auto px-6 py-8">
        <h2 className="font-headline text-2xl text-ketchup dark:text-mustard mb-4">
          {label} price trend
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white dark:bg-grill-light rounded-3xl border border-gray-200 dark:border-grill-lighter p-5">
            <TrendChart points={s.trend} label={label} />
            <p className="text-xs text-gray-400 mt-2">
              Weekly average across the original {s.trendBasketSize} cities
              that priced it (the line holds that group fixed, so new cities
              never bend it), from {formatWeek(COLLECTION_START_WEEK)}, when
              automated weekly collection began. The number in brackets is
              how many of them priced it.
            </p>
          </div>
          <div className="bg-white dark:bg-grill-light rounded-3xl border border-gray-200 dark:border-grill-lighter p-5">
            <h3 className="text-[10px] uppercase tracking-widest text-gray-400 font-medium mb-2">
              Same-city change
            </h3>
            <ul>
              <ChangeLine label="vs previous print" change={s.wow} />
              <ChangeLine label="vs four weeks ago" change={s.fourWeek} />
            </ul>
            {!s.wow && !s.fourWeek ? (
              <p className="text-sm text-gray-400">
                Changes appear once three or more cities are priced in two
                prints.
              </p>
            ) : null}
            {recent.length > 0 ? (
              <>
                <h3 className="text-[10px] uppercase tracking-widest text-gray-400 font-medium mt-5 mb-2">
                  Recent weekly averages
                </h3>
                <ul className="text-sm">
                  {recent.map((p) => (
                    <li
                      key={p.week}
                      className="flex justify-between py-1 text-gray-600 dark:text-gray-300"
                    >
                      <span>{formatWeek(p.week)}</span>
                      <span className="bpi-number font-bold">
                        {money(p.avg)}{" "}
                        <span className="text-xs font-normal text-gray-400">
                          ({p.cities})
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-6 py-8">
        <h2 className="font-headline text-2xl text-ketchup dark:text-mustard mb-6">
          {label} price FAQ
        </h2>
        <div className="space-y-4">
          {faqItems.map((item) => (
            <details
              key={item.q}
              className="group bg-white dark:bg-grill-light rounded-2xl border border-gray-200 dark:border-grill-lighter px-5 py-4"
            >
              <summary className="cursor-pointer list-none flex items-center justify-between gap-4 font-medium text-gray-900 dark:text-white">
                {item.q}
                <span className="text-gray-300 dark:text-gray-600 group-open:rotate-45 transition-transform text-lg leading-none">
                  +
                </span>
              </summary>
              <p className="mt-3 text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
                {item.a}
              </p>
            </details>
          ))}
        </div>
        <p className="text-xs text-gray-400 mt-6">
          Browse{" "}
          <Link href="/prices" className="text-ketchup dark:text-mustard hover:underline">
            all chain prices
          </Link>
          ,{" "}
          {others.map((o) => (
            <span key={o.chain.slug}>
              <Link
                href={`/prices/${o.chain.slug}`}
                className="text-ketchup dark:text-mustard hover:underline"
              >
                {o.chain.label} by city ({money(o.average)} avg)
              </Link>
              ,{" "}
            </span>
          ))}
          <Link href="/cities" className="text-ketchup dark:text-mustard hover:underline">
            every city
          </Link>{" "}
          or{" "}
          <Link href="/about" className="text-ketchup dark:text-mustard hover:underline">
            how we collect prices
          </Link>
          .
        </p>
      </section>
    </main>
  );
}

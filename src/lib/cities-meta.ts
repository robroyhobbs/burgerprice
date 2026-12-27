/**
 * /cities search title and description, built from the latest print.
 * Only cities that printed the newest week count, so the floor and ceiling
 * are a like-for-like board. No usable print -> null, and the page keeps its
 * static copy.
 */

import { shortCityName } from "./newsletter-headline";

export const CITIES_META_TITLE_MAX = 65;
export const CITIES_META_DESCRIPTION_MAX = 160;

export interface CitiesMetaPrint {
  name: string;
  bpi: number | null | undefined;
  weekOf: string | null | undefined;
}

export interface CitiesMeta {
  title: string;
  description: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function weekLabel(weekOf: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(weekOf.slice(0, 10));
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return `${MONTHS[month - 1]} ${Number(m[3])}, ${m[1]}`;
}

const money = (n: number) => `$${n.toFixed(2)}`;

export function buildCitiesMeta(prints: readonly CitiesMetaPrint[]): CitiesMeta | null {
  const usable = prints
    .map((p) => ({
      name: shortCityName(p.name ?? ""),
      bpi: p.bpi,
      week: String(p.weekOf ?? "").slice(0, 10),
    }))
    .filter(
      (p): p is { name: string; bpi: number; week: string } =>
        p.name !== "" &&
        typeof p.bpi === "number" &&
        Number.isFinite(p.bpi) &&
        p.bpi > 0 &&
        weekLabel(p.week) != null,
    );
  if (usable.length < 2) return null;

  const latest = usable.reduce((w, p) => (p.week > w ? p.week : w), usable[0].week);
  const board = usable.filter((p) => p.week === latest).sort((a, b) => a.bpi - b.bpi);
  if (board.length < 2) return null;

  const low = board[0];
  const high = board[board.length - 1];
  const avg = board.reduce((s, p) => s + p.bpi, 0) / board.length;
  const n = board.length;

  const long = `Burger Prices by City: ${low.name} ${money(low.bpi)} to ${high.name} ${money(high.bpi)}`;
  const title = long.length <= CITIES_META_TITLE_MAX ? long : `Burger Prices in ${n} US Cities, Ranked`;

  const full = `Average burger price in ${n} US cities, week of ${weekLabel(latest)}: cheapest ${low.name} ${money(low.bpi)}, priciest ${high.name} ${money(high.bpi)}, ${n}-city avg ${money(avg)}. Weekly.`;
  const description =
    full.length <= CITIES_META_DESCRIPTION_MAX
      ? full
      : `Burger prices in ${n} US cities: cheapest ${low.name} ${money(low.bpi)}, priciest ${high.name} ${money(high.bpi)}. Updated weekly.`;

  return { title, description };
}

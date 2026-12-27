/**
 * /rankings search title and description, built from the latest print.
 * Ranked like the leaderboard: highest BPI is #1. Only cities that printed
 * the newest week count. No usable print -> null, and the page keeps its
 * static copy.
 */

import { shortCityName } from "./newsletter-headline";
import { weekLabel } from "./cities-meta";

export const RANKINGS_META_TITLE_MAX = 65;
export const RANKINGS_META_DESCRIPTION_MAX = 160;

export interface RankingsMetaPrint {
  name: string;
  bpi: number | null | undefined;
  weekOf: string | null | undefined;
}

export interface RankingsMeta {
  title: string;
  description: string;
}

const money = (n: number) => `$${n.toFixed(2)}`;

export function buildRankingsMeta(prints: readonly RankingsMetaPrint[]): RankingsMeta | null {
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
  const board = usable.filter((p) => p.week === latest).sort((a, b) => b.bpi - a.bpi);
  if (board.length < 2) return null;

  const n = board.length;
  const top = board[0];
  const last = board[n - 1];

  const long = `Burger City Rankings: ${top.name} #1 ${money(top.bpi)}, ${last.name} #${n} ${money(last.bpi)}`;
  const title = long.length <= RANKINGS_META_TITLE_MAX ? long : `Burger Price Rankings: ${n} US Cities This Week`;

  const podium = board
    .slice(0, Math.min(3, n - 1))
    .map((p, i) => `#${i + 1} ${p.name} ${money(p.bpi)}`)
    .join(", ");
  const full = `Priciest burger cities, week of ${weekLabel(latest)}: ${podium}. Cheapest of ${n}: ${last.name} ${money(last.bpi)}. Reranked weekly.`;
  const short = `Burger price leaderboard, ${n} US cities: #1 ${top.name} ${money(top.bpi)}, cheapest ${last.name} ${money(last.bpi)}. Reranked weekly.`;
  const description = full.length <= RANKINGS_META_DESCRIPTION_MAX ? full : short;

  return { title, description };
}

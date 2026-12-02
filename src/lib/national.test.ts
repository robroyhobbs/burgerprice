import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";
import type { NationalSeriesCity } from "./national.ts";

register(new URL("./ts-resolve-hook.mjs", import.meta.url));

const {
  FOUNDING_CITY_SLUGS,
  ONE_YEAR_RECAP_WEEK,
  TRACKING_BEGAN_WEEK,
  averageNationalWeeks,
  foundingLongRunChange,
  foundingNationalWeeks,
  likeForLikeNationalChange,
  nationalChartSeries,
} = await import("./national.ts");

function city(
  slug: string,
  weeks: Record<string, number>,
): NationalSeriesCity {
  return {
    slug,
    history: Object.entries(weeks).map(([week_of, bpi_score]) => ({
      week_of,
      bpi_score,
    })),
  };
}

describe("likeForLikeNationalChange", () => {
  it("ignores a city that printed in only one week when board sizes differ", () => {
    const cities = [
      city("austin-tx", { "2026-11-23": 10, "2026-11-30": 12 }),
      city("boston-ma", { "2026-11-23": 20, "2026-11-30": 18 }),
      city("dallas-tx", { "2026-11-30": 100 }),
    ];

    const level = averageNationalWeeks(cities);
    assert.equal(level[0].city_count, 2);
    assert.equal(level[0].avg_bpi, 15);
    assert.equal(level[1].city_count, 3);
    assert.equal(level[1].avg_bpi, 43.33);

    const naive =
      ((level[1].avg_bpi - level[0].avg_bpi) / level[0].avg_bpi) * 100;
    assert.ok(naive > 100);

    const like = likeForLikeNationalChange(cities);
    assert.equal(like, 0);

    const matched = [
      city("austin-tx", { "2026-11-23": 10, "2026-11-30": 12 }),
      city("boston-ma", { "2026-11-23": 20, "2026-11-30": 22 }),
    ];
    const matchedLevel = averageNationalWeeks(matched);
    const matchedNaive =
      ((matchedLevel[1].avg_bpi - matchedLevel[0].avg_bpi) /
        matchedLevel[0].avg_bpi) *
      100;
    assert.equal(likeForLikeNationalChange(matched), matchedNaive);
  });

  it("returns null when no city printed in both weeks", () => {
    assert.equal(
      likeForLikeNationalChange([
        city("austin-tx", { "2026-11-23": 10 }),
        city("dallas-tx", { "2026-11-30": 12 }),
      ]),
      null,
    );
  });
});

describe("Founding 10 long-run series", () => {
  it("keeps the original ten slugs and drops a launch-week city from the recap", () => {
    assert.equal(FOUNDING_CITY_SLUGS.length, 10);
    assert.equal(FOUNDING_CITY_SLUGS.includes("austin-tx"), true);
    assert.equal(FOUNDING_CITY_SLUGS.includes("dallas-tx"), false);

    const cities = [
      city("austin-tx", {
        [TRACKING_BEGAN_WEEK]: 10,
        [ONE_YEAR_RECAP_WEEK]: 12,
      }),
      city("boston-ma", {
        [TRACKING_BEGAN_WEEK]: 20,
        [ONE_YEAR_RECAP_WEEK]: 18,
      }),
      city("dallas-tx", { [ONE_YEAR_RECAP_WEEK]: 100 }),
    ];

    const level = averageNationalWeeks(cities);
    const founding = foundingNationalWeeks(cities);
    assert.equal(level[1].city_count, 3);
    assert.equal(founding.every((point) => point.city_count === 2), true);
    assert.equal(nationalChartSeries(level, founding, cities), founding);

    const recap = foundingLongRunChange(
      cities,
      TRACKING_BEGAN_WEEK,
      ONE_YEAR_RECAP_WEEK,
    );
    assert.ok(recap);
    assert.equal(recap.cityCount, 2);
    assert.equal(recap.fromAvg, 15);
    assert.equal(recap.toAvg, 15);
    assert.equal(recap.changePct, 0);
  });

  it("charts the level series until a city outside the Founding 10 prints", () => {
    const sameSize = [
      city("austin-tx", { "2026-11-23": 10, "2026-11-30": 12 }),
      city("boston-ma", { "2026-11-23": 20, "2026-11-30": 18 }),
    ];
    const sameLevel = averageNationalWeeks(sameSize);
    assert.equal(
      nationalChartSeries(sameLevel, foundingNationalWeeks(sameSize), sameSize),
      sameLevel,
    );

    const missedWeek = [
      city("austin-tx", { "2026-11-23": 10, "2026-11-30": 12 }),
      city("boston-ma", { "2026-11-23": 20 }),
    ];
    const missedLevel = averageNationalWeeks(missedWeek);
    assert.deepEqual(
      missedLevel.map((point) => point.city_count),
      [2, 1],
    );
    assert.equal(
      nationalChartSeries(
        missedLevel,
        foundingNationalWeeks(missedWeek),
        missedWeek,
      ),
      missedLevel,
    );
  });
});

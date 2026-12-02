import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";

register(new URL("./ts-resolve-hook.mjs", import.meta.url));

const {
  CITY_ROSTER,
  isRosterCityLive,
  wageFor,
} = await import("./city-roster.ts");
const { getAllWages, getMinimumWage } = await import("./wages.ts");

const LAUNCH = "2026-12-14";
const BEFORE_LAUNCH = "2026-12-07";
const FIRST_TAPE_WEEK = "2025-12-22";

describe("city roster wages", () => {
  it("gives every roster city a wage on its launch week, or today when it is already live", () => {
    assert.equal(CITY_ROSTER.length, 20);
    const slugs = new Set<string>();
    for (const city of CITY_ROSTER) {
      assert.equal(slugs.has(city.slug), false, city.slug);
      slugs.add(city.slug);
      assert.ok(city.name);
      assert.equal(city.state.length >= 2, true, city.slug);
      assert.equal(Number.isFinite(city.lat), true, city.slug);
      assert.equal(Number.isFinite(city.lng), true, city.slug);
      assert.equal(city.wages.length > 0, true, city.slug);

      const week = city.launchWeek ?? "2026-12-02";
      const wage = wageFor(city.slug, week);
      assert.ok(wage, `${city.slug} has no wage on ${week}`);
      assert.equal(wage.slug, city.slug);
      assert.equal(wage.min_wage > 0, true);
      assert.ok(
        wage.source === "city" || wage.source === "state" || wage.source === "federal",
      );
    }
  });

  it("keeps the ten launch cities out of lookups until 2026-12-14", () => {
    const pending = CITY_ROSTER.filter((city) => city.launchWeek);
    assert.equal(pending.length, 10);
    for (const city of pending) {
      assert.equal(city.launchWeek, LAUNCH);
      assert.equal(isRosterCityLive(city, BEFORE_LAUNCH), false);
      assert.equal(isRosterCityLive(city, LAUNCH), true);
      assert.equal(getMinimumWage(city.slug, BEFORE_LAUNCH), null);
      assert.ok(wageFor(city.slug, BEFORE_LAUNCH));
      const live = getMinimumWage(city.slug, LAUNCH);
      assert.equal(live?.min_wage, wageFor(city.slug, LAUNCH)?.min_wage);
    }

    const before = getAllWages(BEFORE_LAUNCH);
    const onLaunch = getAllWages(LAUNCH);
    assert.equal(Object.keys(before).length, 10);
    assert.equal(Object.keys(onLaunch).length, 20);
    assert.equal(before["dallas-tx"], undefined);
    assert.equal(onLaunch["dallas-tx"]?.min_wage, 7.25);
    assert.equal("seattle-wa" in before, true);
  });
});

describe("wageFor date selection", () => {
  it("uses the prior rate through the day before a new effective date", () => {
    assert.equal(wageFor("san-francisco-ca", "2026-06-29")?.min_wage, 16.99);
    assert.equal(wageFor("san-francisco-ca", "2026-06-30")?.min_wage, 16.99);
    assert.equal(wageFor("los-angeles-ca", "2026-06-29")?.min_wage, 17.87);
    assert.equal(wageFor("chicago-il", "2026-06-29")?.min_wage, 16.6);
    assert.equal(wageFor("portland-or", "2026-06-29")?.min_wage, 15.45);
  });

  it("switches on the effective date and keeps that rate afterward", () => {
    assert.equal(wageFor("san-francisco-ca", "2026-07-01")?.min_wage, 19.61);
    assert.equal(wageFor("san-francisco-ca", "2026-07-01T00:00:00.000Z")?.min_wage, 19.61);
    assert.equal(wageFor("san-francisco-ca", "2026-11-30")?.min_wage, 19.61);
    assert.equal(wageFor("san-francisco-ca", "2026-11-30")?.effective, "2026-07-01");
    assert.equal(wageFor("los-angeles-ca", "2026-07-01")?.min_wage, 18.42);
    assert.equal(wageFor("chicago-il", "2026-07-06")?.min_wage, 17.05);
    assert.equal(wageFor("portland-or", "2026-11-30")?.min_wage, 16.8);
  });

  it("leaves Seattle, New York, Boston, and the $7.25 cities on their published rate", () => {
    for (const week of [FIRST_TAPE_WEEK, "2026-06-29", "2026-11-30"]) {
      assert.equal(wageFor("seattle-wa", week)?.min_wage, 21.3);
      assert.equal(wageFor("new-york-ny", week)?.min_wage, 17);
      assert.equal(wageFor("boston-ma", week)?.min_wage, 15);
      assert.equal(wageFor("austin-tx", week)?.min_wage, 7.25);
      assert.equal(wageFor("nashville-tn", week)?.min_wage, 7.25);
      assert.equal(wageFor("new-orleans-la", week)?.min_wage, 7.25);
    }
  });

  it("picks the 2027 step for Denver, Minneapolis, and San Diego", () => {
    assert.equal(wageFor("denver-co", LAUNCH)?.min_wage, 19.29);
    assert.equal(wageFor("denver-co", "2026-12-28")?.min_wage, 19.29);
    assert.equal(wageFor("denver-co", "2027-01-01")?.min_wage, 19.84);
    assert.equal(wageFor("minneapolis-mn", "2026-12-14")?.min_wage, 16.37);
    assert.equal(wageFor("minneapolis-mn", "2027-01-01")?.min_wage, 17.02);
    assert.equal(wageFor("san-diego-ca", "2026-12-31")?.min_wage, 17.75);
    assert.equal(wageFor("san-diego-ca", "2027-01-01")?.min_wage, 18.35);
  });

  it("returns null before the first entry, for a bad date, and for an unknown slug", () => {
    assert.equal(wageFor("san-francisco-ca", "2022-06-30"), null);
    assert.equal(wageFor("miami-fl", "2026-09-29"), null);
    assert.equal(wageFor("miami-fl", "2026-09-30")?.min_wage, 15);
    assert.equal(wageFor("seattle-wa", "not-a-week"), null);
    assert.equal(wageFor("seattle-wa", ""), null);
    assert.equal(wageFor("no-such-city", "2026-11-30"), null);
  });

  it("hides a city with active: false even when wageFor has a rate", () => {
    const hidden = {
      name: "Hidden",
      state: "ZZ",
      slug: "hidden-zz",
      lat: 0,
      lng: 0,
      active: false,
      launchWeek: "2020-01-01",
      wages: [],
    };
    assert.equal(isRosterCityLive(hidden, "2026-12-14"), false);
  });
});

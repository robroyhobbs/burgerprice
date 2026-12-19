import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";
import type { BpiSnapshot, CityDashboardData, RawPrice } from "./types.ts";

register(new URL("./ts-resolve-hook.mjs", import.meta.url));

const { chartCities, cityProfileData, headerCities, indexCities } = await import(
  "./header-cities.ts"
);

const price: RawPrice = {
  restaurant: "A",
  burger: "B",
  price: 5,
  source: "menu",
  category: "casual",
};

function snap(week: string, bpi: number): BpiSnapshot {
  return {
    id: `s-${week}`,
    city_id: "c",
    week_of: week,
    bpi_score: bpi,
    change_pct: 1,
    cheapest_price: 5,
    cheapest_restaurant: "A",
    most_expensive_price: 20,
    most_expensive_restaurant: "B",
    avg_price: bpi,
    sample_size: 1,
    created_at: "x",
    raw_prices: [price],
  };
}

function city(): CityDashboardData {
  const first = snap("2026-12-07", 9);
  const latest = snap("2026-12-14", 10);
  return {
    city: {
      id: "c",
      name: "Austin",
      state: "TX",
      slug: "austin-tx",
      lat: 30.27,
      lng: -97.74,
    },
    currentSnapshot: latest,
    previousSnapshot: first,
    spotlight: {
      id: "sp",
      city_id: "c",
      week_of: "2026-12-14",
      restaurant_name: "A",
      burger_name: "B",
      price: 5,
      description: "tasty",
    },
    history: [first, latest],
  };
}

describe("headerCities", () => {
  it("drops history and raw prices but keeps the current print", () => {
    const slim = headerCities([city()]);
    assert.equal(slim[0].history.length, 0);
    assert.equal(slim[0].currentSnapshot?.raw_prices.length, 0);
    assert.equal(slim[0].currentSnapshot?.bpi_score, 10);
    assert.equal(slim[0].previousSnapshot, null);
    assert.equal(slim[0].spotlight, null);
  });
});

describe("chartCities", () => {
  it("keeps weekly OHLC fields and strips restaurant rows", () => {
    const slim = chartCities([city()]);
    assert.equal(slim[0].history.length, 2);
    assert.equal(slim[0].history[0].raw_prices.length, 0);
    assert.equal(slim[0].history[1].bpi_score, 10);
    assert.equal(slim[0].history[1].cheapest_price, 5);
    assert.equal(slim[0].history[1].most_expensive_price, 20);
    assert.equal(slim[0].currentSnapshot?.bpi_score, 10);
    assert.equal(slim[0].currentSnapshot?.raw_prices.length, 0);
    assert.equal(slim[0].previousSnapshot, null);
    assert.equal(slim[0].spotlight, null);
  });
});

describe("cityProfileData", () => {
  it("keeps current and previous restaurant rows and strips older weeks", () => {
    const slim = cityProfileData(city());
    assert.equal(slim.history.length, 2);
    assert.equal(slim.history[0].raw_prices.length, 1);
    assert.equal(slim.history[1].raw_prices.length, 1);
    assert.equal(slim.currentSnapshot?.raw_prices.length, 1);
    assert.equal(slim.previousSnapshot?.raw_prices.length, 1);
    assert.equal(slim.spotlight?.restaurant_name, "A");
  });

  it("strips raw prices from weeks that are neither current nor previous", () => {
    const older = snap("2026-11-30", 8);
    const data = city();
    data.history = [older, ...data.history];
    const slim = cityProfileData(data);
    assert.equal(slim.history[0].week_of, "2026-11-30");
    assert.equal(slim.history[0].raw_prices.length, 0);
    assert.equal(slim.history[0].bpi_score, 8);
    assert.equal(slim.history[1].raw_prices.length, 1);
    assert.equal(slim.history[2].raw_prices.length, 1);
  });
});

describe("indexCities", () => {
  it("keeps history length for the New badge and strips restaurant rows", () => {
    const slim = indexCities([city()]);
    assert.equal(slim[0].history.length, 2);
    assert.equal(slim[0].history[0].week_of, "2026-12-07");
    assert.equal(slim[0].history[0].bpi_score, 9);
    assert.equal(slim[0].history[1].raw_prices.length, 0);
    assert.equal(slim[0].currentSnapshot?.change_pct, 1);
    assert.equal(slim[0].city.lat, 30.27);
    assert.equal(slim[0].previousSnapshot, null);
  });
});

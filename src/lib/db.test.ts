import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPoolConfig,
  needsRelaxedSsl,
  poolMax,
  stripSslModeParam,
} from "./db.ts";

describe("Postgres pool config", () => {
  it("keeps pool max modest on Vercel", () => {
    assert.equal(poolMax({}), 10);
    assert.equal(poolMax({ VERCEL: "1" }), 3);
    assert.equal(buildPoolConfig("postgres://u:p@localhost:5432/db", {}).max, 10);
    assert.equal(
      buildPoolConfig("postgres://u:p@localhost:5432/db", { VERCEL: "1" }).max,
      3,
    );
  });

  it("does not force SSL for a local DATABASE_URL", () => {
    const cfg = buildPoolConfig("postgres://u:p@127.0.0.1:5432/db", {});
    assert.equal(cfg.ssl, undefined);
    assert.equal(cfg.connectionString, "postgres://u:p@127.0.0.1:5432/db");
    assert.equal(needsRelaxedSsl("postgres://u:p@localhost:5432/db"), false);
  });

  it("enables TLS for Supabase pooler URLs and strips sslmode", () => {
    const url =
      "postgres://u:p@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require";
    assert.equal(needsRelaxedSsl(url), true);
    assert.equal(
      stripSslModeParam(url),
      "postgres://u:p@aws-0-us-east-1.pooler.supabase.com:6543/postgres",
    );
    const cfg = buildPoolConfig(url, { VERCEL: "1" });
    assert.equal(
      cfg.connectionString,
      "postgres://u:p@aws-0-us-east-1.pooler.supabase.com:6543/postgres",
    );
    assert.deepEqual(cfg.ssl, { rejectUnauthorized: false });
    assert.equal(cfg.max, 3);
  });

  it("enables TLS for a non-local host with sslmode=require", () => {
    const url = "postgres://u:p@db.example.com:5432/bpi?sslmode=require&foo=1";
    const cfg = buildPoolConfig(url, {});
    assert.equal(cfg.connectionString, "postgres://u:p@db.example.com:5432/bpi?foo=1");
    assert.deepEqual(cfg.ssl, { rejectUnauthorized: false });
  });

  it("leaves Cloud SQL socket URLs on the unix host path", () => {
    const cfg = buildPoolConfig(
      "postgres://u:p@/bpi?host=/cloudsql/proj:region:inst",
      {},
    );
    assert.equal(cfg.host, "/cloudsql/proj:region:inst");
    assert.equal(cfg.database, "bpi");
    assert.equal(cfg.ssl, undefined);
  });
});

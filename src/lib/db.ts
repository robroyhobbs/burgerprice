import { Pool, type PoolConfig, type QueryResult, type QueryResultRow } from "pg";

let pool: Pool | null = null;

/** Modest on Vercel so serverless isolates do not exhaust Supabase's pooler. */
export function poolMax(env: NodeJS.ProcessEnv = process.env): number {
  return env.VERCEL ? 3 : 10;
}

function poolDefaults(
  env: NodeJS.ProcessEnv = process.env,
): Pick<
  PoolConfig,
  "keepAlive" | "max" | "connectionTimeoutMillis" | "allowExitOnIdle"
> {
  return {
    keepAlive: true,
    max: poolMax(env),
    connectionTimeoutMillis: 10000,
    allowExitOnIdle: true,
  };
}

function hostnameOf(databaseUrl: string): string {
  try {
    return new URL(databaseUrl).hostname.toLowerCase();
  } catch {
    const match = databaseUrl.match(/@([^/:?]+)/);
    return match ? match[1].toLowerCase() : "";
  }
}

function sslModeOf(databaseUrl: string): string | null {
  const match = databaseUrl.match(/[?&]sslmode=([^&]*)/i);
  return match ? decodeURIComponent(match[1]).toLowerCase() : null;
}

function isLocalHost(host: string): boolean {
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.endsWith(".localhost")
  );
}

function isSupabaseHost(databaseUrl: string, host: string): boolean {
  const haystack = `${host} ${databaseUrl}`.toLowerCase();
  return haystack.includes("supabase.co") || haystack.includes("supabase.com");
}

/**
 * Supabase (and other hosted Postgres with sslmode=require) needs TLS.
 * node-pg 8.x treats sslmode=require as verify-full unless we override ssl.
 */
export function needsRelaxedSsl(databaseUrl: string): boolean {
  const host = hostnameOf(databaseUrl);
  if (isSupabaseHost(databaseUrl, host)) return true;
  if (!host || isLocalHost(host)) return false;
  const mode = sslModeOf(databaseUrl);
  return (
    mode === "require" ||
    mode === "prefer" ||
    mode === "verify-ca" ||
    mode === "verify-full" ||
    mode === "no-verify"
  );
}

/**
 * pg-connection-string parses sslmode out of connectionString and overwrites
 * PoolConfig.ssl. Strip it so `ssl: { rejectUnauthorized: false }` sticks.
 */
export function stripSslModeParam(databaseUrl: string): string {
  const qIndex = databaseUrl.indexOf("?");
  if (qIndex === -1) return databaseUrl;
  const base = databaseUrl.slice(0, qIndex);
  const kept = databaseUrl
    .slice(qIndex + 1)
    .split("&")
    .filter((part) => {
      if (!part) return false;
      const key = decodeURIComponent(part.split("=")[0] ?? "").toLowerCase();
      return key !== "sslmode" && key !== "uselibpqcompat";
    });
  return kept.length > 0 ? `${base}?${kept.join("&")}` : base;
}

/**
 * Build a pg Pool config from DATABASE_URL.
 * Supports Cloud SQL Unix socket URLs like:
 *   postgres://user:pass@/dbname?host=/cloudsql/project:region:instance
 *
 * Prefer connectionString when there is no socket host param (avoids
 * mishandling special characters in passwords). When a socket host is
 * present, parse user/password/database carefully without relying solely
 * on `new URL()` for the password segment.
 */
export function buildPoolConfig(
  databaseUrl: string,
  env: NodeJS.ProcessEnv = process.env,
): PoolConfig {
  const hostMatch = databaseUrl.match(/[?&]host=([^&]*)/);
  const socketHost = hostMatch ? decodeURIComponent(hostMatch[1]) : null;
  const defaults = poolDefaults(env);

  if (socketHost && (socketHost.startsWith("/cloudsql/") || socketHost.startsWith("/"))) {
    // postgres[ql]://user:password@/database?...
    // Capture password until the '@/' that precedes the db name so encoded
    // or unusual password characters are less likely to break parsing.
    const credMatch = databaseUrl.match(
      /^postgres(?:ql)?:\/\/([^:/?#]+):([^@]*)@\/([^?]*)/i,
    );

    if (credMatch) {
      return {
        user: decodeURIComponent(credMatch[1]),
        password: decodeURIComponent(credMatch[2]),
        database: decodeURIComponent(credMatch[3]),
        host: socketHost,
        ...defaults,
      };
    }

    // Fallback for atypical URL shapes
    const url = new URL(databaseUrl);
    return {
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.replace(/^\//, "")),
      host: socketHost,
      ...defaults,
    };
  }

  if (needsRelaxedSsl(databaseUrl)) {
    return {
      connectionString: stripSslModeParam(databaseUrl),
      ssl: { rejectUnauthorized: false },
      ...defaults,
    };
  }

  return {
    connectionString: databaseUrl,
    ...defaults,
  };
}

export function getPool(): Pool {
  if (pool) return pool;

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set");
  }

  pool = new Pool(buildPoolConfig(databaseUrl));
  pool.on("error", (err) => {
    console.error("Unexpected Postgres pool error:", err);
  });
  return pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

/** Reset the lazy pool (tests / hot reload). */
export async function closePool(): Promise<void> {
  if (!pool) return;
  const p = pool;
  pool = null;
  await p.end();
}

/**
 * Minimal LLM transport for cron research/generation.
 *
 * Provider selection (prod-first):
 * 1. Gemini when GEMINI_MODEL is set AND Vertex (GOOGLE_CLOUD_PROJECT + ADC
 *    on Cloud Run) or a Gemini/Google API key is available.
 * 2. DeepSeek when DEEPSEEK_API_KEY is set.
 *
 * Prod deploy already sets GEMINI_MODEL, GOOGLE_CLOUD_PROJECT, and
 * GOOGLE_CLOUD_LOCATION — no DEEPSEEK_API_KEY secret. Vertex calls use the
 * Cloud Run runtime service account via the metadata server (ADC).
 */

import { COLLECT_FETCH_TIMEOUT_MS } from "./collect-budget";

export type LlmProvider = "gemini" | "deepseek";

export function resolveLlmProvider(): LlmProvider {
  const geminiModel = process.env.GEMINI_MODEL?.trim();
  if (geminiModel) {
    const hasVertex = Boolean(process.env.GOOGLE_CLOUD_PROJECT?.trim());
    const hasApiKey = Boolean(
      process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim(),
    );
    if (hasVertex || hasApiKey) return "gemini";
  }
  if (process.env.DEEPSEEK_API_KEY?.trim()) return "deepseek";

  throw new Error(
    "No LLM configured. Set GEMINI_MODEL with GOOGLE_CLOUD_PROJECT (Vertex/ADC) " +
      "or GEMINI_API_KEY/GOOGLE_API_KEY, or set DEEPSEEK_API_KEY.",
  );
}

export async function callJsonLlm(
  systemPrompt: string,
  userPrompt: string,
): Promise<string> {
  const provider = resolveLlmProvider();
  const call = () =>
    provider === "gemini"
      ? callGeminiJson(systemPrompt, userPrompt)
      : callDeepSeekJson(systemPrompt, userPrompt);

  const callStartedAt = Date.now();
  const callBudgetMs =
    process.env.VERCEL === "1" ? LLM_VERCEL_CALL_BUDGET_MS : Number.POSITIVE_INFINITY;

  // Retry transient failures (429 / 5xx / network / timeout / empty body).
  // 429s are per-minute quota, so back off exponentially with jitter long enough
  // to cross into the next quota window instead of hammering it.
  let lastErr: unknown;
  for (let attempt = 0; attempt < LLM_MAX_ATTEMPTS; attempt++) {
    if (attempt > 0 && Date.now() - callStartedAt >= callBudgetMs) break;
    try {
      const text = stripJsonFences(await call());
      if (text) return text;
      lastErr = new Error(`${provider} returned an empty response`);
    } catch (err) {
      lastErr = err;
      if (!isTransientLlmError(err)) throw err;
    }
    if (attempt < LLM_MAX_ATTEMPTS - 1) {
      const delay = llmRetryDelayMs(attempt, isRateLimitError(lastErr));
      if (Date.now() - callStartedAt + delay >= callBudgetMs) break;
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  // Primary still rate-limited or timed out after backoff: try the configured
  // fallbacks (e.g. same model on a regional endpoint, then an older/lighter model).
  const fallbackNotes: string[] = [];
  if (
    provider === "gemini" &&
    (isRateLimitError(lastErr) || isTimeoutError(lastErr)) &&
    Date.now() - callStartedAt < callBudgetMs
  ) {
    for (const target of parseGeminiFallbacks(process.env.GEMINI_FALLBACK_TARGETS)) {
      if (Date.now() - callStartedAt >= callBudgetMs) break;
      for (let attempt = 0; attempt < 2; attempt++) {
        if (Date.now() - callStartedAt >= callBudgetMs) break;
        try {
          const text = stripJsonFences(await callGeminiJson(systemPrompt, userPrompt, target));
          if (text) {
            lastLlmServedBy = `${target.model}@${target.location}`;
            console.warn(`LLM fallback served by ${lastLlmServedBy}`);
            return text;
          }
        } catch (err) {
          const status = /API error (\d{3})/.exec(String(err instanceof Error ? err.message : err))?.[1] ?? "err";
          if (attempt === 1 || !isTransientLlmError(err)) {
            fallbackNotes.push(`${target.model}@${target.location} ${status}`);
          }
          if (!isTransientLlmError(err)) break;
          console.warn(
            `LLM fallback ${target.model}@${target.location} failed: ${String(err instanceof Error ? err.message : err).slice(0, 120)}`,
          );
        }
        if (attempt === 0) await new Promise((r) => setTimeout(r, llmRetryDelayMs(0, true)));
      }
    }
  }
  if (fallbackNotes.length > 0) {
    // Lead with the fallback outcomes: collect truncates errors to 300 chars.
    const msg = lastErr instanceof Error ? lastErr.message : String(lastErr);
    throw new Error(`[fallbacks: ${fallbackNotes.join(", ")}] ${msg}`);
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export interface GeminiTarget {
  model: string;
  location: string;
}

/** Set when a fallback target (not the primary) answered the last call. */
let lastLlmServedBy: string | null = null;

/** Read and clear which fallback served the most recent calls (null = primary). */
export function takeLlmFallbackUsed(): string | null {
  const v = lastLlmServedBy;
  lastLlmServedBy = null;
  return v;
}

/**
 * "gemini-3.7-flash@us-central1;gemini-2.5-flash@global" → targets. Accepts
 * ";" (the Cloud Run deploy action splits env_vars on ",") or ",".
 */
export function parseGeminiFallbacks(raw: string | undefined): GeminiTarget[] {
  if (!raw) return [];
  return raw
    .split(/[;,]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [model, location] = part.split("@").map((x) => x.trim());
      return { model, location: location || "global" };
    })
    .filter((t) => /^[a-z0-9.-]+$/i.test(t.model) && /^[a-z0-9-]+$/i.test(t.location));
}

export const LLM_MAX_ATTEMPTS = 4;
/** Cap retries/fallbacks for a single LLM call on Vercel Hobby (300s hard cap). */
export const LLM_VERCEL_CALL_BUDGET_MS = 180_000;

/** True for quota / rate-limit failures (HTTP 429, RESOURCE_EXHAUSTED). */
export function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /API error 429\b|RESOURCE_EXHAUSTED/.test(msg);
}

/**
 * Delay before retry number `attempt + 1`. Rate limits: 8s, 16s, 30s (cap)
 * plus up to 50% jitter, so retries land in a fresh per-minute
 * window. Other transient errors: 2s, 4s, 8s plus jitter.
 */
export function llmRetryDelayMs(
  attempt: number,
  rateLimited: boolean,
  random: () => number = Math.random,
): number {
  const base = rateLimited ? 8_000 : 2_000;
  const cap = rateLimited ? 30_000 : 10_000;
  const exp = Math.min(cap, base * 2 ** attempt);
  return Math.round(exp + exp * 0.5 * random());
}

export function isTimeoutError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /timed out after \d+ms/i.test(msg);
}

export function isTransientLlmError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  if (/API error (429|5\d\d)\b/.test(msg)) return true;
  if (isTimeoutError(err)) return true;
  // fetch() network failures surface as TypeError("fetch failed")
  return err instanceof TypeError || /fetch failed|ECONNRESET|ETIMEDOUT|socket hang up/i.test(msg);
}

/** Models sometimes wrap JSON in ```json fences despite responseMimeType. */
export function stripJsonFences(text: string): string {
  const t = (text ?? "").trim();
  const m = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return m ? m[1].trim() : t;
}

async function callDeepSeekJson(
  systemPrompt: string,
  userPrompt: string,
): Promise<string> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    throw new Error("DEEPSEEK_API_KEY environment variable is required");
  }

  const response = await fetch("https://api.deepseek.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "deepseek-chat",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.7,
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`DeepSeek API error ${response.status}: ${text}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? "";
}

async function callGeminiJson(
  systemPrompt: string,
  userPrompt: string,
  target?: GeminiTarget,
): Promise<string> {
  const model = target?.model ?? process.env.GEMINI_MODEL!.trim();
  const apiKey =
    process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
  const project = process.env.GOOGLE_CLOUD_PROJECT?.trim();
  const location =
    target?.location ?? (process.env.GOOGLE_CLOUD_LOCATION?.trim() || "us-central1");

  // Gemini 3.x: omit temperature/topP/topK; use thinkingLevel for latency.
  // Gemini 2.x: keep temperature for reachable older models.
  const isGemini3 = model.startsWith("gemini-3.");
  const generationConfig: Record<string, unknown> = {
    responseMimeType: "application/json",
  };
  if (isGemini3) {
    generationConfig.thinkingConfig = { thinkingLevel: "LOW" };
  } else {
    generationConfig.temperature = 0.7;
  }

  const body = {
    systemInstruction: {
      parts: [{ text: systemPrompt }],
    },
    contents: [
      {
        role: "user",
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig,
  };

  let url: string;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (project) {
    // Vertex AI on Cloud Run: ADC via metadata server (no API key secret).
    // Global endpoint host is aiplatform.googleapis.com (not global-aiplatform…).
    // Regional locations keep ${location}-aiplatform.googleapis.com.
    const token = await getGcpAccessToken();
    headers.Authorization = `Bearer ${token}`;
    const host =
      location === "global"
        ? "https://aiplatform.googleapis.com"
        : `https://${location}-aiplatform.googleapis.com`;
    url =
      `${host}/v1/projects/${project}` +
      `/locations/${location}/publishers/google/models/${model}:generateContent`;
  } else if (apiKey) {
    url =
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent` +
      `?key=${encodeURIComponent(apiKey)}`;
  } else {
    throw new Error(
      "Gemini configured without GOOGLE_CLOUD_PROJECT or GEMINI_API_KEY/GOOGLE_API_KEY",
    );
  }

  const response = await fetchWithTimeout(
    url,
    {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    },
    COLLECT_FETCH_TIMEOUT_MS,
    project ? "Vertex generateContent" : "Gemini generateContent",
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gemini API error ${response.status}: ${text}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? "")
    .join("")
    .trim();
  return text ?? "";
}

/**
 * AbortController cap for Vertex calls. API-key Gemini and DeepSeek are
 * left uncapped here; the collect budget is what stops a new city.
 */
async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number | undefined,
  label: string,
): Promise<Response> {
  if (timeoutMs == null) return fetch(url, init);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`${label} timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Cloud Run / GCE metadata server access token (ADC). */
async function getGcpAccessToken(): Promise<string> {
  const res = await fetchWithTimeout(
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
    { headers: { "Metadata-Flavor": "Google" } },
    COLLECT_FETCH_TIMEOUT_MS,
    "GCP metadata token",
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Failed to fetch GCP ADC token from metadata server (${res.status}): ${text}`,
    );
  }
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error("Metadata server returned no access_token");
  }
  return data.access_token;
}

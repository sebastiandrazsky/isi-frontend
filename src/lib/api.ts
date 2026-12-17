// Fetch wrapper for the ISI backend. GET endpoints read NEXT_PUBLIC_API_URL;
// scenario simulation goes through the same-origin /api/scenario proxy.
//
// GETs revalidate every 300 s. The backend only re-materializes data on a
// schedule, so a 5-minute cache saves per-request round-trips.

import type {
  ISIComposite,
  CountryDetail,
  CountryHistory,
  AxisRegistryEntry,
  AxisDetail,
  ScenarioResponse,
  MethodologyVersionsResponse,
} from "./types";
import { validateScenarioInput } from "./scenarioValidation";

function getBaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_API_URL;
  if (!url) {
    throw new Error(
      "NEXT_PUBLIC_API_URL is not set. " +
        "Configure it in .env.local (e.g. http://localhost:8000)."
    );
  }
  return url.replace(/\/+$/, "");
}

class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly endpoint: string,
    public readonly body: string
  ) {
    super(`API ${status} on ${endpoint}: ${body}`);
    this.name = "ApiError";
  }
}

async function fetchJson<T>(path: string): Promise<T> {
  const base = getBaseUrl();
  const url = `${base}${path}`;

  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ApiError(res.status, path, body);
  }

  return res.json() as Promise<T>;
}

export function fetchISI(): Promise<ISIComposite> {
  return fetchJson<ISIComposite>("/isi");
}

export function fetchCountry(code: string): Promise<CountryDetail> {
  return fetchJson<CountryDetail>(`/country/${encodeURIComponent(code)}`);
}

export function fetchAxes(): Promise<AxisRegistryEntry[]> {
  return fetchJson<AxisRegistryEntry[]>("/axes");
}

export function fetchAxis(axisId: number): Promise<AxisDetail> {
  return fetchJson<AxisDetail>(`/axis/${axisId}`);
}

export function fetchHistory(code: string): Promise<CountryHistory> {
  return fetchJson<CountryHistory>(`/country/${encodeURIComponent(code)}/history`);
}

export function fetchMethodologyVersions(): Promise<MethodologyVersionsResponse> {
  return fetchJson<MethodologyVersionsResponse>("/methodology/versions");
}

export type FailureKind =
  | "ROUTE_MISSING"
  | "BAD_INPUT"
  | "SERVICE_ERROR"
  | "TRANSPORT_LAYER_BLOCKED";

export function classifyFetchError(err: unknown): FailureKind {
  if (err instanceof ApiError && err.status === 404) return "ROUTE_MISSING";
  if (err instanceof ApiError && err.status === 400) return "BAD_INPUT";
  if (err instanceof TypeError && /failed to fetch/i.test(err.message)) return "TRANSPORT_LAYER_BLOCKED";
  if (err instanceof ApiError && err.status === 0) return "TRANSPORT_LAYER_BLOCKED";
  return "SERVICE_ERROR";
}

const isDev = typeof process !== "undefined" && process.env?.NODE_ENV !== "production";
const _loggedKeys = new Set<string>();
const MAX_LOGGED_KEYS = 200;

function logOnce(key: string, ...args: unknown[]) {
  if (!isDev) return;
  if (_loggedKeys.has(key)) return;
  if (_loggedKeys.size >= MAX_LOGGED_KEYS) _loggedKeys.clear();
  _loggedKeys.add(key);
  console.error("[ISI Scenario]", ...args);
}

/**
 * Run a scenario through the same-origin /api/scenario proxy.
 *
 * Payload (scenario-v1): { country: "SE", adjustments: { <AXIS_KEY>: float } }
 *
 * Invalid input throws ApiError(400) before any request is sent. A 400 from
 * the backend carries its message and should not be retried; 500 and 502
 * are retryable by the caller.
 */
export async function fetchScenario(
  countryCode: string,
  adjustments: Record<string, number>,
  signal?: AbortSignal,
): Promise<ScenarioResponse> {
  const validation = validateScenarioInput(countryCode, adjustments);
  if (!validation.valid) {
    const err = new ApiError(400, "/api/scenario", validation.reason);
    logOnce("preflight", `BAD_INPUT: ${validation.reason}`);
    throw err;
  }

  const payload = validation.payload;

  if (isDev) {
    console.log("SCENARIO PAYLOAD", payload);
  }

  try {
    const res = await fetch("/api/scenario", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      let errorMessage = text;
      try {
        const parsed = JSON.parse(text);
        if (typeof parsed.detail === "string") errorMessage = parsed.detail;
        else if (typeof parsed.error === "string") errorMessage = parsed.error;
        else if (typeof parsed.message === "string") errorMessage = parsed.message;
      } catch {
        // Not JSON; keep the raw text.
      }

      const err = new ApiError(res.status, "/api/scenario", errorMessage);
      const kind = classifyFetchError(err);
      logOnce(`${kind}-${res.status}`, `${kind}: status=${res.status} body=${errorMessage}`);
      throw err;
    }

    const json = await res.json();
    return json as ScenarioResponse;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === "AbortError") throw err;

    const kind = classifyFetchError(err);
    logOnce(`${kind}-network`, `${kind}: ${String(err)}`);
    throw err;
  }
}

export { ApiError };

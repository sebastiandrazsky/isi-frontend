import type {
  ScoreClassification,
  ISICompositeCountry,
  AxisRegistryEntry,
} from "./types";
import { FIELD_TO_SLUG } from "./axisRegistry";
import { formatAxisFull } from "./presentation";

// formatScore lives in presentation.ts. Re-exported so existing imports from
// this module keep working.
export { formatScore } from "./presentation";

/**
 * Convert a snake_case backend key into a human-readable title.
 * e.g. "fuel_gas_natural" → "Fuel Gas Natural"
 *      "hhi_normalized"   → "HHI Normalized"
 */
export function humanizeKey(key: string): string {
  return key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bHhi\b/g, "HHI")
    .replace(/\bIsi\b/g, "ISI")
    .replace(/\bEu\b/g, "EU")
    .replace(/\bUsd\b/g, "USD");
}

/** Format a score as a percentage (0-100%), or an em-dash for null. */
export function formatScorePercent(score: number | null | undefined): string {
  if (score === null || score === undefined) return "—";
  return `${(score * 100).toFixed(1)}%`;
}

export function formatNumber(n: number): string {
  return n.toLocaleString("en-US");
}

const CLASSIFICATION_LABELS: Record<ScoreClassification, string> = {
  highly_concentrated: "Highly Concentrated",
  moderately_concentrated: "Moderately Concentrated",
  mildly_concentrated: "Mildly Concentrated",
  unconcentrated: "Unconcentrated",
};

const CLASSIFICATION_DESCRIPTIONS: Record<ScoreClassification, string> = {
  highly_concentrated:
    "HHI ≥ 0.50 — Extreme concentration in one or very few external sources.",
  moderately_concentrated:
    "HHI 0.25–0.49 — Significant concentration across a small number of sources.",
  mildly_concentrated:
    "HHI 0.15–0.24 — Moderate spread, but notable concentration remains.",
  unconcentrated:
    "HHI < 0.15 — Broadly distributed across many external sources.",
};

export function classificationLabel(
  c: ScoreClassification | null | undefined
): string {
  if (!c) return "N/A";
  return CLASSIFICATION_LABELS[c];
}

export function classificationDescription(
  c: ScoreClassification
): string {
  return CLASSIFICATION_DESCRIPTIONS[c];
}

export function classifyScore(score: number): ScoreClassification {
  if (score >= 0.5) return "highly_concentrated";
  if (score >= 0.25) return "moderately_concentrated";
  if (score >= 0.15) return "mildly_concentrated";
  return "unconcentrated";
}

/** Percentile rank (0-100): the share of scores strictly below this one. */
export function computePercentile(
  score: number,
  allScores: number[]
): number {
  if (allScores.length === 0) return 0;
  const below = allScores.filter((s) => s < score).length;
  return Math.round((below / allScores.length) * 100);
}

/** Positive means above the mean, i.e. more concentrated. */
export function deviationFromMean(
  score: number | null,
  mean: number | null
): number | null {
  if (score === null || mean === null) return null;
  return score - mean;
}

export function extractCompositeScores(
  countries: ISICompositeCountry[]
): number[] {
  return countries
    .map((c) => c.isi_composite)
    .filter((s): s is number => s !== null);
}

/** Population standard deviation (divides by n, not n - 1). */
export function computeStdDev(scores: number[]): number {
  if (scores.length === 0) return 0;
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const variance =
    scores.reduce((sum, s) => sum + (s - mean) ** 2, 0) / scores.length;
  return Math.sqrt(variance);
}

export function computeMedian(scores: number[]): number {
  if (scores.length === 0) return 0;
  const sorted = [...scores].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Axis count, names and field keys come from the data and the registry.
// Do not hardcode them.

/** Returns the axis_N_* keys sorted numerically by N, so axis_10 follows axis_9. */
export function discoverAxisFieldKeys(
  sample: ISICompositeCountry
): string[] {
  return Object.keys(sample)
    .filter((key) => /^axis_\d+_/.test(key))
    .sort((a, b) => {
      const numA = parseInt(a.match(/^axis_(\d+)_/)?.[1] ?? "0", 10);
      const numB = parseInt(b.match(/^axis_(\d+)_/)?.[1] ?? "0", 10);
      return numA - numB;
    });
}

/**
 * Matches discovered axis keys to registry entries. Build axis columns with
 * this rather than by hand.
 */
export function deriveAxisColumns(
  sample: ISICompositeCountry,
  registry: AxisRegistryEntry[]
): { fieldKey: string; axisId: number; label: string; slug: string; tooltip: string }[] {
  const fieldKeys = discoverAxisFieldKeys(sample);
  const registryMap = new Map<number, AxisRegistryEntry>();
  for (const entry of registry) registryMap.set(entry.id, entry);

  return fieldKeys.map((key) => {
    const axisNum = parseInt(key.match(/^axis_(\d+)_/)?.[1] ?? "0", 10);
    const entry = registryMap.get(axisNum);
    const slug = entry?.slug ?? FIELD_TO_SLUG[key] ?? key.replace(/^axis_\d+_/, "");
    return {
      fieldKey: key,
      axisId: axisNum,
      label: formatAxisFull(slug),
      slug,
      tooltip: entry
        ? `${entry.description} (${entry.unit})`
        : "Axis metadata unavailable",
    };
  });
}

export function getAxisScores(
  c: ISICompositeCountry
): { key: string; label: string; value: number | null }[] {
  const fieldKeys = discoverAxisFieldKeys(c);
  return fieldKeys.map((key) => {
    const slug = FIELD_TO_SLUG[key] ?? key.replace(/^axis_\d+_/, "");
    return {
      key,
      label: formatAxisFull(slug),
      value: getCountryNumericField(c, key),
    };
  });
}

/**
 * Axis fields (axis_N_*) are keyed dynamically and missing from the static
 * type, so the cast lives here instead of in every component.
 */
export function getCountryField(
  c: ISICompositeCountry,
  field: string,
): number | string | boolean | null {
  return (c as unknown as Record<string, number | string | boolean | null>)[field] ?? null;
}

/** Like getCountryField, but returns null for any non-number value. */
export function getCountryNumericField(
  c: ISICompositeCountry,
  field: string,
): number | null {
  const val = (c as unknown as Record<string, unknown>)[field];
  return typeof val === "number" ? val : null;
}

export function countrySlug(code: string): string {
  return code.toLowerCase();
}

/** Backend axis slugs are already lowercase, so they are used as-is. */
export function axisHref(slug: string): string {
  return `/axis/${slug}`;
}

export function countryHref(code: string): string {
  return `/country/${countrySlug(code)}`;
}

const AGGREGATE_LABELS = new Set([
  "TOTAL",
  "Total",
  "total",
  "WORLD",
  "World",
  "world",
  "ALL",
  "AGGREGATE",
  "SUBTOTAL",
]);

/** Returns true if a partner entry is an aggregate row (e.g. TOTAL) rather than a bilateral partner. */
export function isAggregatePartner(partner: string): boolean {
  const trimmed = partner.trim();
  return AGGREGATE_LABELS.has(trimmed) || /^total$/i.test(trimmed);
}

/** Format a large volume number in compact notation (e.g. 15.41B, 2.31M). Trailing zeros stripped. */
export function formatCompactVolume(value: number): string {
  const abs = Math.abs(value);
  let raw: string;
  let suffix: string;
  if (abs >= 1e12) { raw = (value / 1e12).toFixed(2); suffix = "T"; }
  else if (abs >= 1e9) { raw = (value / 1e9).toFixed(2); suffix = "B"; }
  else if (abs >= 1e6) { raw = (value / 1e6).toFixed(2); suffix = "M"; }
  else if (abs >= 1e3) { raw = (value / 1e3).toFixed(2); suffix = "K"; }
  else { return value.toFixed(2).replace(/\.?0+$/, ""); }
  return raw.replace(/\.?0+$/, "") + suffix;
}

/**
 * 1-based rank, where 1 is the highest score (most concentrated).
 * Returns null if the score is not in the set.
 */
export function computeRank(
  score: number,
  allScores: number[]
): number | null {
  if (allScores.length === 0) return null;
  const sorted = [...allScores].sort((a, b) => b - a);
  const idx = sorted.findIndex((s) => s === score);
  return idx >= 0 ? idx + 1 : null;
}

/**
 * Population variance of a country's axis scores. Returns null if fewer than
 * minAxes scores are non-null.
 */
export function computeAxisVariance(
  c: ISICompositeCountry,
  minAxes: number = 3
): number | null {
  const scores = getAxisScores(c)
    .map((a) => a.value)
    .filter((v): v is number => v !== null);
  if (scores.length < minAxes) return null;
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  return scores.reduce((sum, s) => sum + (s - mean) ** 2, 0) / scores.length;
}

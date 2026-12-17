// Each axis's contribution to cross-country variance. On the EU-27 data,
// defense (~35%) and logistics (~34%) together account for ~69%.

import { ALL_AXIS_SLUGS, AXIS_FIELD_MAP, type AxisSlug } from "./axisRegistry";
import type { ISICompositeCountry } from "./types";

export interface AxisVarianceEntry {
  slug: AxisSlug;
  /** Population variance (divides by n) across countries */
  variance: number;
  /** Share of total cross-axis variance (0–1) */
  share: number;
  /** Coefficient of variation (σ / μ) */
  cv: number;
  min: number;
  max: number;
  mean: number;
  /** Number of countries with non-null scores */
  n: number;
}

/**
 * share = axis variance / sum of all axis variances. Axes with fewer than two
 * scores get zeros. Returns entries sorted by share, largest first.
 */
export function computeVarianceDecomposition(
  countries: ISICompositeCountry[],
): AxisVarianceEntry[] {
  const entries: AxisVarianceEntry[] = [];
  let totalVariance = 0;

  for (const slug of ALL_AXIS_SLUGS) {
    const field = AXIS_FIELD_MAP[slug];
    const scores = countries
      .map((c) => (c as unknown as Record<string, unknown>)[field])
      .filter((v): v is number => typeof v === "number" && !Number.isNaN(v));

    if (scores.length < 2) {
      entries.push({
        slug,
        variance: 0,
        share: 0,
        cv: 0,
        min: 0,
        max: 0,
        mean: 0,
        n: scores.length,
      });
      continue;
    }

    const n = scores.length;
    const mean = scores.reduce((a, b) => a + b, 0) / n;
    const variance = scores.reduce((sum, s) => sum + (s - mean) ** 2, 0) / n;
    const stdDev = Math.sqrt(variance);
    const cv = mean > 0 ? stdDev / mean : 0;

    totalVariance += variance;
    entries.push({
      slug,
      variance,
      share: 0, // filled below
      cv,
      min: Math.min(...scores),
      max: Math.max(...scores),
      mean,
      n,
    });
  }

  if (totalVariance > 0) {
    for (const entry of entries) {
      entry.share = entry.variance / totalVariance;
    }
  }

  return entries.sort((a, b) => b.share - a.share);
}

export function computeCompositeVariance(
  countries: ISICompositeCountry[],
): { variance: number; stdDev: number; mean: number; n: number } {
  const scores = countries
    .map((c) => c.isi_composite)
    .filter((v): v is number => typeof v === "number");

  if (scores.length < 2) {
    return { variance: 0, stdDev: 0, mean: 0, n: scores.length };
  }

  const n = scores.length;
  const mean = scores.reduce((a, b) => a + b, 0) / n;
  const variance = scores.reduce((sum, s) => sum + (s - mean) ** 2, 0) / n;

  return { variance, stdDev: Math.sqrt(variance), mean, n };
}

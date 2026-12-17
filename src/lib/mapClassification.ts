// Map bands use the HHI concentration thresholds. The palette is sequential
// blue, light to dark as concentration rises, so the order stays readable for
// colourblind viewers and in print.

const T_MILD = 0.15;
const T_MODERATE = 0.25;
const T_HIGH = 0.50;

// CSS custom properties so dark mode can override the fills.

const C_UNCONCENTRATED = "var(--color-map-fill-unconcentrated)";
const C_MILD           = "var(--color-map-fill-mild)";
const C_MODERATE       = "var(--color-map-fill-moderate)";
const C_HIGH           = "var(--color-map-fill-high)";
const C_NO_DATA        = "var(--color-map-fill-nodata)";

export type ClassificationBand =
  | "unconcentrated"
  | "mildly_concentrated"
  | "moderately_concentrated"
  | "highly_concentrated"
  | "no_data";

/** null, undefined, NaN and Infinity all map to the no-data fill. */
export function classify(score: number | null | undefined): string {
  if (score === null || score === undefined || !Number.isFinite(score)) {
    return C_NO_DATA;
  }
  if (score < T_MILD) return C_UNCONCENTRATED;
  if (score < T_MODERATE) return C_MILD;
  if (score < T_HIGH) return C_MODERATE;
  return C_HIGH;
}

export function classifyBand(
  score: number | null | undefined,
): ClassificationBand {
  if (score === null || score === undefined || !Number.isFinite(score)) {
    return "no_data";
  }
  if (score < T_MILD) return "unconcentrated";
  if (score < T_MODERATE) return "mildly_concentrated";
  if (score < T_HIGH) return "moderately_concentrated";
  return "highly_concentrated";
}

export function classificationBandLabel(band: ClassificationBand): string {
  switch (band) {
    case "unconcentrated":
      return "Unconcentrated";
    case "mildly_concentrated":
      return "Mildly Concentrated";
    case "moderately_concentrated":
      return "Moderately Concentrated";
    case "highly_concentrated":
      return "Highly Concentrated";
    case "no_data":
      return "No Data";
  }
}

export interface LegendItem {
  readonly color: string;
  readonly label: string;
  readonly band: ClassificationBand;
}

export const LEGEND_ITEMS: readonly LegendItem[] = [
  { color: C_UNCONCENTRATED, label: "< 0.15", band: "unconcentrated" },
  { color: C_MILD, label: "0.15\u20130.24", band: "mildly_concentrated" },
  { color: C_MODERATE, label: "0.25\u20130.49", band: "moderately_concentrated" },
  { color: C_HIGH, label: "\u2265 0.50", band: "highly_concentrated" },
  { color: C_NO_DATA, label: "No data", band: "no_data" },
] as const;

/** Format score to 4 decimal places, or em-dash for null. */
export function formatMapScore(score: number | null | undefined): string {
  if (score === null || score === undefined || !Number.isFinite(score)) {
    return "\u2014";
  }
  return score.toFixed(4);
}

/** Format delta with +/− prefix (typographic minus), or em-dash for null. */
export function formatDelta(delta: number | null | undefined): string {
  if (delta === null || delta === undefined || !Number.isFinite(delta)) {
    return "\u2014";
  }
  if (delta >= 0) return `+${delta.toFixed(4)}`;
  return `\u2212${Math.abs(delta).toFixed(4)}`;
}

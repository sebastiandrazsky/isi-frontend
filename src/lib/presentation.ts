// Display formatting for backend values. Components should not render raw
// backend keys, enum literals or snake_case strings; pass them through here.

import { normalizeAxisKey, type AxisSlug } from "./axisRegistry";

// Short labels for charts and compact UI: one name per axis, no slashes.

const AXIS_SHORT: Record<AxisSlug, string> = {
  financial: "Financial",
  energy: "Energy",
  technology: "Technology",
  defense: "Defense",
  critical_inputs: "Critical Inputs",
  logistics: "Logistics",
} as const;

// Full titles for headings, tooltips and axis pages. These leave out the
// "semiconductor" and "freight" qualifiers found in some backend keys.

const AXIS_FULL: Record<AxisSlug, string> = {
  financial: "Financial External Supplier Concentration",
  energy: "Energy External Supplier Concentration",
  technology: "Technology External Supplier Concentration",
  defense: "Defense External Supplier Concentration",
  critical_inputs: "Critical Inputs External Supplier Concentration",
  logistics: "Logistics External Supplier Concentration",
} as const;

/**
 * Short axis label for charts and compact UI. Accepts any backend key format
 * (slug, long-form, prefixed).
 *
 * financial_external_supplier_concentration → "Financial"
 * energy → "Energy"
 * technology_semiconductor_external_supplier_concentration → "Technology"
 */
export function formatAxisShort(key: string): string {
  if (key in AXIS_SHORT) return AXIS_SHORT[key as AxisSlug];
  const slug = normalizeAxisKey(key);
  if (slug) return AXIS_SHORT[slug];
  return formatEnum(key);
}

/**
 * Full axis title. Accepts the same key formats as formatAxisShort.
 *
 * financial → "Financial External Supplier Concentration"
 * critical_inputs_raw_materials_external_supplier_concentration
 *   → "Critical Inputs External Supplier Concentration"
 */
export function formatAxisFull(key: string): string {
  if (key in AXIS_FULL) return AXIS_FULL[key as AxisSlug];
  const slug = normalizeAxisKey(key);
  if (slug) return AXIS_FULL[slug];
  return formatEnum(key);
}

/**
 * Convert any snake_case or ALL_CAPS enum value to clean Title Case.
 *
 * BOTH_CHANNELS → "Both Channels"
 * highly_concentrated → "Highly Concentrated"
 * CHANNEL_A → "Channel A"
 * simple → "Simple"
 */
export function formatEnum(value: string): string {
  if (typeof value !== "string") return String(value);
  const trimmed = value.trim();
  if (trimmed.length === 0) return trimmed;
  if (/^\d+(\.\d+)?$/.test(trimmed)) return trimmed;
  return trimmed
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bHhi\b/g, "HHI")
    .replace(/\bIsi\b/g, "ISI")
    .replace(/\bEu\b/g, "EU")
    .replace(/\bUsd\b/g, "USD");
}

/**
 * Format a decimal ratio as a percentage.
 *
 * type = "control" (default): shift-pill format, 0 decimals, signed.
 *   -0.15 → "−15%"
 *    0.10 → "+10%"
 *    0    → "Base"
 *
 * type = "share": display format, 1 decimal, unsigned.
 *   0.4312 → "43.1%"
 *
 * type = "delta": signed, 4 decimal places.
 *   -0.0023 → "−0.0023"
 *    0.0150 → "+0.0150"
 */
export function formatPercentage(
  value: number,
  type: "control" | "share" | "delta" = "control",
): string {
  if (type === "share") {
    return `${(value * 100).toFixed(1)}%`;
  }
  if (type === "delta") {
    if (value >= 0) return `+${value.toFixed(4)}`;
    return `−${Math.abs(value).toFixed(4)}`;
  }
  if (value === 0) return "Base";
  const pct = Math.round(value * 100);
  if (pct < 0) return `−${Math.abs(pct)}%`;
  return `+${pct}%`;
}

/**
 * Format a numeric score to exactly 4 decimal places.
 * Returns em-dash for null/undefined.
 */
export function formatScore(score: number | null | undefined): string {
  if (score === null || score === undefined) return "—";
  return score.toFixed(4);
}

/** Signed, 4 decimal places, with a typographic minus (U+2212). */
export function formatDelta(delta: number): string {
  if (delta >= 0) return `+${delta.toFixed(4)}`;
  return `−${Math.abs(delta).toFixed(4)}`;
}

export function formatSeverity(severity: string): string {
  return formatEnum(severity);
}

/**
 * Replaces raw dataset codes and version suffixes in source strings with
 * readable names.
 *
 * "Eurostat nrg_ti_sff" → "Eurostat Energy Trade"
 * "Eurostat Comext ds-045409" → "Eurostat Comext Trade Statistics"
 * "SIPRI Arms Transfers Database v2.1" → "SIPRI Arms Transfers Database"
 * "UN Comtrade HS6 rev4" → "UN Comtrade Trade Statistics"
 */
const DATASET_RULES: [RegExp, string][] = [
  [/Eurostat\s+nrg_\w+/i, "Eurostat Energy Trade"],
  [/Eurostat\s+Comext\s+ds-\d+/i, "Eurostat Comext Trade Statistics"],
  [/Eurostat\s+ds-\d+/i, "Eurostat Trade Statistics"],
  [/Eurostat\s+nama_\w+/i, "Eurostat National Accounts"],
  [/Eurostat\s+bop_\w+/i, "Eurostat Balance of Payments"],
  [/Eurostat\s+\w{2,4}_\w+/i, "Eurostat Trade Statistics"],
  [/UN\s+Comtrade\s+HS\d+\s*\w*/i, "UN Comtrade Trade Statistics"],
  [/UN\s+Comtrade\s+\w+/i, "UN Comtrade Trade Statistics"],
  [/(SIPRI\s+Arms\s+Transfers\s+Database)\s+v[\d.]+/i, "$1"],
  // Fallbacks for any other source: strip a trailing "v2.1" or "rev4".
  [/\s+v\d+[\d.]*/, ""],
  [/\s+rev\d+/i, ""],
];

export function formatDataset(source: string): string {
  if (typeof source !== "string") return String(source);
  let result = source.trim();
  for (const [pattern, replacement] of DATASET_RULES) {
    if (pattern.test(result)) {
      result = result.replace(pattern, replacement);
      break; // First match wins; keep specific rules above generic ones.
    }
  }
  return result;
}

/**
 * Format a backend category or subcategory value.
 *
 * "rare_earths" → "Rare Earths"
 * "integrated_circuits" → "Integrated Circuits"
 * "legacy_discrete" → "Legacy Discrete"
 */
export function formatCategory(value: string): string {
  return formatEnum(value);
}

/** Alias for formatAxisShort. */
export function formatAxisLabel(key: string): string {
  return formatAxisShort(key);
}

/**
 * Development-only guard: check if a rendered string contains underscores.
 * Call at render boundaries to catch raw backend key leaks.
 */
export function guardUnderscore(value: string, context?: string): void {
  if (process.env.NODE_ENV !== "development") return;
  if (typeof value === "string" && value.includes("_")) {
    console.error(
      `[ISI Presentation] Underscore leak in rendered text: "${value}"` +
        (context ? ` (context: ${context})` : "") +
        `. All backend keys must pass through the presentation layer.`
    );
  }
}

/**
 * Format a large volume in compact notation (K, M, B, T).
 * At most 2 decimal places, trailing zeros stripped.
 *
 * 2448506954.27 → "2.45B"
 * 15000000      → "15M"
 * 1000000       → "1M"
 * 1500          → "1.5K"
 * 123.456       → "123.46"
 */
export function formatVolume(value: number): string {
  const abs = Math.abs(value);
  let num: string;
  if (abs >= 1e12) {
    num = stripTrailingZeros((value / 1e12).toFixed(2)) + "T";
  } else if (abs >= 1e9) {
    num = stripTrailingZeros((value / 1e9).toFixed(2)) + "B";
  } else if (abs >= 1e6) {
    num = stripTrailingZeros((value / 1e6).toFixed(2)) + "M";
  } else if (abs >= 1e3) {
    num = stripTrailingZeros((value / 1e3).toFixed(2)) + "K";
  } else {
    num = stripTrailingZeros(value.toFixed(2));
  }
  return num;
}

/** Strip trailing zeros after decimal point, and the dot itself if unneeded. */
function stripTrailingZeros(s: string): string {
  if (!s.includes(".")) return s;
  return s.replace(/\.?0+$/, "");
}

/**
 * Development-only guard: detect unformatted numeric strings in rendered output.
 * Flags:
 *   - 9+ digit raw integers (e.g. "2448506954")
 *   - Scientific notation (e.g. "1.23e+10")
 */
export function guardNumericLeak(value: string, context?: string): void {
  if (process.env.NODE_ENV !== "development") return;
  if (typeof value !== "string") return;
  const trimmed = value.trim();
  if (/\d{9,}/.test(trimmed)) {
    console.error(
      `[ISI Numeric] Raw long integer leak: "${trimmed}"` +
        (context ? ` (context: ${context})` : "") +
        `. Use formatVolume() or formatScore().`
    );
  }
  if (/\d+[eE][+-]?\d+/.test(trimmed)) {
    console.error(
      `[ISI Numeric] Scientific notation leak: "${trimmed}"` +
        (context ? ` (context: ${context})` : "") +
        `. Use formatVolume() or formatScore().`
    );
  }
}

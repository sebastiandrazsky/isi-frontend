// Axis slugs, display names, and the mapping from backend keys and legacy
// names to slugs. presentation.ts keeps its own copy of the short and full
// names, so a rename has to be made in both files.
//
// The ISI measures Herfindahl-Hirschman concentration of external suppliers,
// so every axis is shown as "[Domain] External Supplier Concentration".
//
// To add an axis, add it to AXIS_CANONICAL_NAMES and AXIS_FIELD_MAP. The type
// checker then flags every Record<AxisSlug, ...> that needs an entry.

export const AXIS_CANONICAL_NAMES = {
  financial: "Financial External Supplier Concentration",
  energy: "Energy External Supplier Concentration",
  technology: "Technology External Supplier Concentration",
  defense: "Defense External Supplier Concentration",
  critical_inputs: "Critical Inputs External Supplier Concentration",
  logistics: "Logistics External Supplier Concentration",
} as const;

export type AxisSlug = keyof typeof AXIS_CANONICAL_NAMES;

export const ALL_AXIS_SLUGS = Object.keys(AXIS_CANONICAL_NAMES) as AxisSlug[];

/** Short names for compact UI such as radar charts and badges. */
export const AXIS_SHORT_NAMES: Record<AxisSlug, string> = {
  financial: "Financial",
  energy: "Energy",
  technology: "Technology",
  defense: "Defense",
  critical_inputs: "Critical Inputs",
  logistics: "Logistics",
} as const;

export function getAxisShortName(slug: string): string {
  if (slug in AXIS_SHORT_NAMES) return AXIS_SHORT_NAMES[slug as AxisSlug];
  const normalized = normalizeAxisKey(slug);
  if (normalized && normalized in AXIS_SHORT_NAMES) return AXIS_SHORT_NAMES[normalized];
  const canonical = getCanonicalAxisName(slug);
  return canonical.replace(/\s*External Supplier Concentration$/i, "") || canonical;
}

/**
 * Short display label for any axis slug, backend key or long-form name.
 * Use this for display instead of getAxisShortName or getCanonicalAxisName.
 */
export function formatAxisLabel(key: string): string {
  return getAxisShortName(key);
}

/** Axis slug to ISICompositeCountry field key. */
export const AXIS_FIELD_MAP: Record<AxisSlug, string> = {
  financial: "axis_1_financial",
  energy: "axis_2_energy",
  technology: "axis_3_technology",
  defense: "axis_4_defense",
  critical_inputs: "axis_5_critical_inputs",
  logistics: "axis_6_logistics",
};

export const FIELD_TO_SLUG: Record<string, AxisSlug> = Object.fromEntries(
  Object.entries(AXIS_FIELD_MAP).map(([slug, field]) => [field, slug as AxisSlug])
) as Record<string, AxisSlug>;

/**
 * Backend axis_name values to slug. The backend may send legacy names such as
 * "Financial Sovereignty". This is the only place they are recognized.
 */
const BACKEND_NAME_TO_SLUG: Record<string, AxisSlug> = {
  "Financial Sovereignty": "financial",
  "Energy Dependency": "energy",
  "Technology Dependency": "technology",
  "Defense Industrial Dependency": "defense",
  "Critical Inputs Dependency": "critical_inputs",
  "Logistics Dependency": "logistics",
  // Names derived by capitalizing the field key suffix.
  "Financial": "financial",
  "Energy": "energy",
  "Technology": "technology",
  "Defense": "defense",
  "Critical Inputs": "critical_inputs",
  "Critical inputs": "critical_inputs",
  "Logistics": "logistics",
};

/**
 * Full display name for an axis. Accepts a slug ("financial"), a backend
 * axis_name ("Financial Sovereignty"), a short name ("Financial"), a canonical
 * name or a long-form key, optionally prefixed with "Axis N: ".
 *
 * Unknown input is returned with only the "Axis N: " prefix removed, and is
 * logged as an error in development.
 */
export function getCanonicalAxisName(input: string): string {
  const stripped = input.replace(/^Axis \d+:\s*/, "");

  if (stripped in AXIS_CANONICAL_NAMES) {
    return AXIS_CANONICAL_NAMES[stripped as AxisSlug];
  }

  if (stripped in BACKEND_NAME_TO_SLUG) {
    return AXIS_CANONICAL_NAMES[BACKEND_NAME_TO_SLUG[stripped]];
  }

  const canonicalValues = Object.values(AXIS_CANONICAL_NAMES) as string[];
  if (canonicalValues.includes(stripped)) {
    return stripped;
  }

  const normalized = normalizeAxisKey(stripped);
  if (normalized && normalized in AXIS_CANONICAL_NAMES) {
    return AXIS_CANONICAL_NAMES[normalized as AxisSlug];
  }

  if (process.env.NODE_ENV === "development") {
    console.error(
      `[axisRegistry] Unresolvable axis input: "${input}". ` +
      `Expected a known slug, backend name, or canonical name.`
    );
  }

  // Show the raw input rather than break rendering in production.
  return stripped;
}

/**
 * Resolve a backend axis_name or slug to its canonical slug.
 * Returns null if unresolvable.
 */
export function resolveAxisSlug(input: string): AxisSlug | null {
  const stripped = input.replace(/^Axis \d+:\s*/, "");

  if (stripped in AXIS_CANONICAL_NAMES) return stripped as AxisSlug;
  if (stripped in BACKEND_NAME_TO_SLUG) return BACKEND_NAME_TO_SLUG[stripped];

  if (stripped in FIELD_TO_SLUG) return FIELD_TO_SLUG[stripped];

  const normalized = normalizeAxisKey(stripped);
  if (normalized) return normalized;

  return null;
}

/** Long-form axis keys as sent by the backend. */
const LONG_KEY_TO_SLUG: Record<string, AxisSlug> = {
  financial_external_supplier_concentration: "financial",
  energy_external_supplier_concentration: "energy",
  technology_semiconductor_external_supplier_concentration: "technology",
  defense_external_supplier_concentration: "defense",
  critical_inputs_raw_materials_external_supplier_concentration: "critical_inputs",
  logistics_freight_external_supplier_concentration: "logistics",
};

/**
 * Map a slug, a long-form key, or any key starting with a slug to its slug.
 * Returns null if nothing matches.
 */
export function normalizeAxisKey(input: string): AxisSlug | null {
  if (input in AXIS_CANONICAL_NAMES) return input as AxisSlug;
  if (input in LONG_KEY_TO_SLUG) return LONG_KEY_TO_SLUG[input];
  const stripped = input
    .replace(/_?external_supplier_concentration$/i, "")
    .replace(/_?raw_materials$/i, "")
    .replace(/_?semiconductor$/i, "")
    .replace(/_?freight$/i, "");
  if (stripped in AXIS_CANONICAL_NAMES) return stripped as AxisSlug;
  for (const slug of ALL_AXIS_SLUGS) {
    if (input.startsWith(slug)) return slug;
  }
  return null;
}

// Legacy naming that must not reach the UI. assertCanonicalLabel checks for it
// in development.
const FORBIDDEN_PATTERNS = [
  /\bDependency\b/i,
  /\bSovereignty\b/i,
  /\bExternal Concentration\b(?! )/i, // "External Concentration" without "Supplier" following
];

// Stricter recheck for matches of the "External Concentration" pattern above.
const FORBIDDEN_EXTERNAL_CONCENTRATION = /External\s+Concentration(?!\s+Supplier)/i;

/**
 * Throw in development if a label uses legacy axis naming. Call at render
 * boundaries to catch labels that bypass the registry. No-op in production.
 */
export function assertCanonicalLabel(label: string, context?: string): void {
  if (process.env.NODE_ENV !== "development") return;

  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(label)) {
      // Allowed when it is part of "External Supplier Concentration".
      if (pattern.source.includes("External Concentration")) {
        if (!FORBIDDEN_EXTERNAL_CONCENTRATION.test(label)) continue;
      }
      throw new Error(
        `[ISI Naming Violation] Illegal axis label detected: "${label}"` +
        (context ? ` in ${context}` : "") +
        `. All axis labels must use canonical "[Domain] External Supplier Concentration" form. ` +
        `Use getCanonicalAxisName() from @/lib/axisRegistry.`
      );
    }
  }
}

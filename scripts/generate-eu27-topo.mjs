/**
 * Build public/eu27.topo.json from Natural Earth 10m country boundaries.
 *
 * Usage: node scripts/generate-eu27-topo.mjs
 *
 * Prerequisites: npm install topojson-server topojson-simplify topojson-client
 */

import { writeFileSync } from "fs";
import { topology } from "topojson-server";
import { presimplify, quantile, simplify } from "topojson-simplify";

const EU27_ISO_A2 = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR",
  "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL",
  "PL", "PT", "RO", "SK", "SI", "ES", "SE",
]);

// Natural Earth 10m: highest resolution available, public domain.
const NE_URL =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson";

// Override map for countries whose ISO_A2 is -99 in Natural Earth
const NAME_TO_ISO = {
  France: "FR",
  Norway: "NO",
};

// Wide enough for Cyprus and the Nordics. The Canary Islands fall outside it.
const EUROPE = { minLon: -26, maxLon: 45, minLat: 34, maxLat: 72 };

function resolveISO(f) {
  if (f.properties.ISO_A2 && f.properties.ISO_A2 !== "-99") return f.properties.ISO_A2;
  if (f.properties.ISO_A2_EH && f.properties.ISO_A2_EH !== "-99") return f.properties.ISO_A2_EH;
  const name = f.properties.NAME || f.properties.NAME_EN;
  return NAME_TO_ISO[name] ?? null;
}

/** Vertex mean of a [lon, lat] ring, not an area-weighted centroid. */
function ringCentroid(ring) {
  let sLon = 0, sLat = 0;
  for (const [lon, lat] of ring) { sLon += lon; sLat += lat; }
  return [sLon / ring.length, sLat / ring.length];
}

function inEurope([lon, lat]) {
  return lon >= EUROPE.minLon && lon <= EUROPE.maxLon &&
         lat >= EUROPE.minLat && lat <= EUROPE.maxLat;
}

/**
 * Keep only the polygons (with their holes) whose outer ring centroid falls
 * inside the European bounding box. This drops overseas regions such as
 * French Guiana, Réunion and Guadeloupe but keeps islands like Corsica,
 * Sardinia and Crete.
 */
function clipToEurope(geom) {
  if (geom.type === "Polygon") {
    const outerCentroid = ringCentroid(geom.coordinates[0]);
    return inEurope(outerCentroid) ? geom : null;
  }
  if (geom.type === "MultiPolygon") {
    const kept = geom.coordinates.filter((polygon) => {
      const outerCentroid = ringCentroid(polygon[0]);
      return inEurope(outerCentroid);
    });
    if (kept.length === 0) return null;
    if (kept.length === 1) return { type: "Polygon", coordinates: kept[0] };
    return { type: "MultiPolygon", coordinates: kept };
  }
  return geom;
}

function mergeByISO(features) {
  const byISO = new Map();
  for (const f of features) {
    const iso = f.properties.ISO_A2;
    if (!byISO.has(iso)) {
      byISO.set(iso, { ...f });
    } else {
      const existing = byISO.get(iso);
      const a = existing.geometry;
      const b = f.geometry;
      const polysA = a.type === "MultiPolygon" ? a.coordinates : [a.coordinates];
      const polysB = b.type === "MultiPolygon" ? b.coordinates : [b.coordinates];
      existing.geometry = {
        type: "MultiPolygon",
        coordinates: [...polysA, ...polysB],
      };
    }
  }
  return [...byISO.values()];
}

async function main() {
  console.log("⬇  Downloading Natural Earth 10m countries…");
  const res = await fetch(NE_URL);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const world = await res.json();
  console.log(`   ${world.features.length} total features`);

  const rawEU = [];
  for (const f of world.features) {
    const iso = resolveISO(f);
    if (!iso || !EU27_ISO_A2.has(iso)) continue;
    const clipped = clipToEurope(f.geometry);
    if (!clipped) continue;
    rawEU.push({
      type: "Feature",
      geometry: clipped,
      properties: { ISO_A2: iso, NAME: f.properties.NAME || f.properties.NAME_EN },
    });
  }
  console.log(`   ${rawEU.length} raw EU-27 features after clip`);

  // Natural Earth 10m can list the same country more than once (e.g. France).
  const merged = mergeByISO(rawEU);
  console.log(`   ${merged.length} merged EU-27 features`);

  let rawPts = 0;
  for (const f of merged) {
    const polys = f.geometry.type === "MultiPolygon"
      ? f.geometry.coordinates
      : [f.geometry.coordinates];
    for (const p of polys) for (const r of p) rawPts += r.length;
  }
  console.log(`   ${rawPts.toLocaleString()} coordinate points (pre-topology)`);

  const found = new Set(merged.map((f) => f.properties.ISO_A2));
  for (const code of EU27_ISO_A2) {
    if (!found.has(code)) console.warn(`   ⚠ Missing: ${code}`);
  }

  // Quantization of 1e6 gives a few meters of precision over this extent.
  console.log("🔧 Converting to TopoJSON with shared arcs…");
  const geojson = { type: "FeatureCollection", features: merged };
  let topo = topology({ countries: geojson }, 1e6);

  let topoPts = 0;
  topo.arcs.forEach((a) => (topoPts += a.length));
  console.log(`   ${topo.arcs.length} arcs, ${topoPts.toLocaleString()} points (post-topology)`);

  // Light simplification, visually lossless at normal web zoom.
  // quantile(topo, p) returns the weight that keeps roughly a fraction p of the
  // non-endpoint points, so p = 0.20 keeps about a fifth of them.
  topo = presimplify(topo);
  const threshold = quantile(topo, 0.20);
  topo = simplify(topo, threshold);

  let finalPts = 0;
  topo.arcs.forEach((a) => (finalPts += a.length));
  console.log(`   ${finalPts.toLocaleString()} points after simplification`);

  const json = JSON.stringify(topo);
  const kb = (json.length / 1024).toFixed(1);
  writeFileSync("public/eu27.topo.json", json);
  console.log(`✅ Written public/eu27.topo.json (${kb} KB)`);
  console.log(`   ${topo.objects.countries.geometries.length} geometries, ${topo.arcs.length} arcs`);
}

main().catch((err) => {
  console.error("❌", err);
  process.exit(1);
});

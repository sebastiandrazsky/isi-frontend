"use client";

import { memo, useMemo, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  formatAxisShort,
  formatAxisFull,
  formatScore,
  formatDelta,
} from "@/lib/presentation";

/**
 * SVG radar chart for multi-axis country profiles. Hover shows an axis
 * tooltip; click opens that axis on the country page.
 *
 * Takes axis slugs only. Axis labels are resolved here with
 * formatAxisShort/formatAxisFull, never taken from props or backend fields.
 */

const GRID_RINGS = [0.25, 0.5, 0.75, 1.0] as const;
const LABEL_OFFSET = 1.22; // label distance from center in radii, kept low so labels don't clip
const LABEL_FONT_SIZE = 10.5;
const LABEL_LINE_HEIGHT = 13;
const LABEL_MAX_CHARS = 18;
const VB_SIZE = 460;
const RADAR_RADIUS = Math.round(VB_SIZE * 0.28); // 129, leaving room around the rings for labels
const MARGIN = (VB_SIZE - RADAR_RADIUS * 2) / 2;
const LEGEND_HEIGHT = 28; // space below chart for legend
const DATA_POINT_RADIUS = 3.5;
const GRID_STROKE = 0.8;
const GRID_OPACITY = 0.28;
const OUTER_RING_OPACITY = 0.40;

interface RadarAxisInput {
  slug: string;
  value: number | null;
}

export interface RadarAxisMeta {
  euMeanScore?: number | null;
  deviation?: number | null;
  rank?: number | null;
  totalRanked?: number | null;
}

export interface RadarOverlay {
  axes: RadarAxisInput[];
  label: string;
  color: string;
}

interface RadarChartProps {
  /** Primary country's scores, as slug and value only */
  axes: RadarAxisInput[];
  /** EU mean per axis (same order as axes), for reference overlay */
  euMean?: (number | null)[];
  /** Second country overlay (two-country comparison mode) */
  compareAxes?: RadarAxisInput[];
  compareLabel?: string;
  /** Multiple country overlays (3-4 country comparison mode) */
  overlays?: RadarOverlay[];
  /** Primary country's name, for the legend and aria-label */
  label?: string;
  /** Country code for axis navigation (e.g. "SE") */
  countryCode?: string;
  /** Per-axis metadata for tooltip display. Must match axes order. */
  axisMeta?: RadarAxisMeta[];
}

/** Splits at " / " first, then word-wraps segments longer than LABEL_MAX_CHARS. */
function wrapLabel(text: string): string[] {
  const segments = text.includes(" / ") ? text.split(" / ") : [text];
  const lines: string[] = [];

  for (const segment of segments) {
    if (segment.length <= LABEL_MAX_CHARS) {
      lines.push(segment);
      continue;
    }
    const words = segment.split(" ");
    let current = "";
    for (const word of words) {
      if (current && (current + " " + word).length > LABEL_MAX_CHARS) {
        lines.push(current);
        current = word;
      } else {
        current = current ? current + " " + word : word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function fmtScore(v: number | null | undefined): string {
  return formatScore(v ?? null);
}

interface TooltipData {
  label: string;
  score: number | null;
  euMean: number | null;
  deviation: number | null;
  rank: number | null;
  totalRanked: number | null;
}

function RadarTooltip({
  data,
  mouseX,
  mouseY,
}: {
  data: TooltipData;
  mouseX: number;
  mouseY: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // Estimated size; flips to the other side of the cursor near viewport edges.
  const style = useMemo(() => {
    const pad = 16;
    const approxW = 260;
    const approxH = 140;
    let left = mouseX + pad;
    let top = mouseY + pad;
    if (typeof window !== "undefined") {
      if (left + approxW > window.innerWidth - pad) left = mouseX - approxW - pad;
      if (top + approxH > window.innerHeight - pad) top = mouseY - approxH - pad;
    }
    return { position: "fixed" as const, left, top, zIndex: 50 };
  }, [mouseX, mouseY]);

  return (
    <div
      ref={ref}
      role="tooltip"
      style={style}
      className="pointer-events-none rounded-lg border border-border-primary bg-surface-primary px-4 py-3 shadow-[var(--shadow-tooltip)]"
    >
      <p className="mb-2 text-sm font-semibold text-text-primary">
        {data.label}
      </p>
      <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
        <span className="text-text-quaternary">Score</span>
        <span className="font-mono text-text-secondary">
          {fmtScore(data.score)}
        </span>
        <span className="text-text-quaternary">Cohort Mean</span>
        <span className="font-mono text-text-secondary">
          {fmtScore(data.euMean)}
        </span>
        <span className="text-text-quaternary">Deviation</span>
        <span className="font-mono text-text-secondary">
          {data.deviation != null
            ? formatDelta(data.deviation)
            : "—"}
        </span>
        {data.rank != null && data.totalRanked != null && (
          <>
            <span className="text-text-quaternary">Rank</span>
            <span className="font-mono text-text-secondary">
              {data.rank} / {data.totalRanked}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

/** Pie-slice path centered on axis `index`, used as the hover and click target. */
function buildWedge(
  index: number,
  n: number,
  cx: number,
  cy: number,
  reach: number,
): string {
  const step = (2 * Math.PI) / n;
  const centerAngle = step * index - Math.PI / 2;
  const halfStep = step / 2;
  const a1 = centerAngle - halfStep;
  const a2 = centerAngle + halfStep;
  const x1 = cx + reach * Math.cos(a1);
  const y1 = cy + reach * Math.sin(a1);
  const x2 = cx + reach * Math.cos(a2);
  const y2 = cy + reach * Math.sin(a2);
  // large-arc=0: the wedge spans 2π/n, which is under π for n >= 3. sweep=1 is clockwise.
  return `M ${cx} ${cy} L ${x1} ${y1} A ${reach} ${reach} 0 0 1 ${x2} ${y2} Z`;
}

export const RadarChart = memo(function RadarChart({
  axes,
  euMean,
  compareAxes,
  compareLabel,
  overlays,
  label,
  countryCode,
  axisMeta,
}: RadarChartProps) {
  const router = useRouter();

  // All hooks must run before the early returns below.
  const [hoveredAxis, setHoveredAxis] = useState<number | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const touchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const safeAxes = useMemo(
    () =>
      axes.filter(
        (a): a is RadarAxisInput =>
          a != null &&
          typeof a.slug === "string" &&
          a.slug.length > 0,
      ),
    [axes],
  );

  const resolvedAxes = useMemo(
    () =>
      safeAxes.map((a) => {
        const shortLabel = formatAxisShort(a.slug);
        const fullLabel = formatAxisFull(a.slug);
        const safeValue =
          a.value === null || a.value === undefined || !Number.isFinite(a.value)
            ? null
            : Math.max(0, Math.min(1, a.value));
        return { slug: a.slug, label: shortLabel, fullLabel, value: safeValue };
      }),
    [safeAxes],
  );

  const n = resolvedAxes.length;

  const radius = RADAR_RADIUS;
  const vbCenterX = VB_SIZE / 2;
  const vbCenterY = VB_SIZE / 2;
  const angleStep = n > 0 ? (2 * Math.PI) / n : 0;

  const polarToXY = useCallback(
    (value: number, index: number) => {
      const angle = angleStep * index - Math.PI / 2;
      const safeVal = Number.isFinite(value) ? value : 0;
      return {
        x: vbCenterX + radius * safeVal * Math.cos(angle),
        y: vbCenterY + radius * safeVal * Math.sin(angle),
      };
    },
    [angleStep, vbCenterX, vbCenterY, radius],
  );

  const buildPath = useCallback(
    (values: (number | null)[]) => {
      const points = values.map((v, i) => {
        const safe = v != null && Number.isFinite(v) ? v : 0;
        return polarToXY(safe, i);
      });
      return (
        points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ") + " Z"
      );
    },
    [polarToXY],
  );

  const hasLegend = !!(euMean || compareAxes || (overlays && overlays.length > 0));
  const totalHeight = VB_SIZE + (hasLegend ? LEGEND_HEIGHT : 0);
  const legendY = VB_SIZE + 2;

  const primaryPath = useMemo(() => buildPath(resolvedAxes.map((a) => a.value)), [buildPath, resolvedAxes]);
  const euMeanPath = useMemo(
    () => (euMean ? buildPath(euMean) : null),
    [buildPath, euMean],
  );
  const comparePath = useMemo(
    () => (compareAxes && compareAxes.length > 0 ? buildPath(compareAxes.map((a) => a?.value ?? null)) : null),
    [buildPath, compareAxes],
  );

  const overlayPaths = useMemo(() => {
    if (!overlays || overlays.length === 0) return [];
    return overlays.map((ov) => ({
      path: buildPath(ov.axes.map((a) => a?.value ?? null)),
      label: ov.label,
      color: ov.color,
    }));
  }, [buildPath, overlays]);

  const wedgeReach = radius * 1.15;

  const handleAxisHover = useCallback((index: number) => {
    setHoveredAxis(index);
  }, []);

  const handleAxisMove = useCallback((e: React.MouseEvent) => {
    setMousePos({ x: e.clientX, y: e.clientY });
  }, []);

  const handleAxisLeave = useCallback(() => {
    setHoveredAxis(null);
  }, []);

  // Touch has no mouseleave, so a tap shows the tooltip for 2s.
  const handleAxisTouch = useCallback(
    (e: React.TouchEvent, index: number) => {
      // Stop the synthesized click, which would navigate on the first tap.
      e.preventDefault();
      const touch = e.touches[0];
      if (touch) {
        setMousePos({ x: touch.clientX, y: touch.clientY });
      }
      setHoveredAxis(index);
      if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
      touchTimerRef.current = setTimeout(() => setHoveredAxis(null), 2000);
    },
    [],
  );

  const handleAxisClick = useCallback(
    (index: number) => {
      if (!countryCode) return;
      const slug = resolvedAxes[index]?.slug;
      if (slug) {
        router.push(`/country/${countryCode}#axis-${slug}`);
      }
    },
    [countryCode, resolvedAxes, router],
  );

  const handleAxisKeyDown = useCallback(
    (e: React.KeyboardEvent, index: number) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleAxisClick(index);
      }
    },
    [handleAxisClick],
  );

  const tooltipData: TooltipData | null = useMemo(() => {
    if (hoveredAxis === null) return null;
    const axis = resolvedAxes[hoveredAxis];
    if (!axis) return null;

    const meta = axisMeta?.[hoveredAxis];
    const euMeanVal = meta?.euMeanScore ?? euMean?.[hoveredAxis] ?? null;
    const deviation =
      meta?.deviation ??
      (axis.value != null && euMeanVal != null
        ? axis.value - euMeanVal
        : null);

    return {
      label: axis.fullLabel,
      score: axis.value,
      euMean: euMeanVal,
      deviation,
      rank: meta?.rank ?? null,
      totalRanked: meta?.totalRanked ?? null,
    };
  }, [hoveredAxis, resolvedAxes, axisMeta, euMean]);

  if (n === 0) return null;
  if (axes.length === 0 || safeAxes.length === 0) return null;

  const svg = (
    <svg
      viewBox={`0 0 ${VB_SIZE} ${totalHeight}`}
      preserveAspectRatio="xMidYMid meet"
      className="mx-auto w-full"
      style={{ overflow: "visible" }}
      shapeRendering="geometricPrecision"
      textRendering="optimizeLegibility"
      strokeLinejoin="round"
      role="img"
      aria-roledescription="radar chart"
      aria-label={
        label
          ? `Radar chart showing multi-axis profile for ${label}`
          : "Radar chart showing multi-axis profile"
      }
    >
      {/* Grid rings share one stroke width; opacity sets the outer ring apart. */}
      {GRID_RINGS.map((r) => (
        <polygon
          key={r}
          points={Array.from({ length: n }, (_, i) => {
            const p = polarToXY(r, i);
            return `${p.x},${p.y}`;
          }).join(" ")}
          fill="none"
          stroke="var(--color-chart-border)"
          strokeWidth={GRID_STROKE}
          strokeOpacity={r === 1.0 ? OUTER_RING_OPACITY : GRID_OPACITY}
          vectorEffect="non-scaling-stroke"
        />
      ))}

      {resolvedAxes.map((_, i) => {
        const p = polarToXY(1, i);
        return (
          <line
            key={i}
            x1={vbCenterX}
            y1={vbCenterY}
            x2={p.x}
            y2={p.y}
            stroke="var(--color-chart-border)"
            strokeWidth={GRID_STROKE}
            strokeOpacity={GRID_OPACITY}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}

      {GRID_RINGS.map((r) => (
        <text
          key={r}
          x={vbCenterX}
          y={vbCenterY - radius * r}
          dx={5}
          textAnchor="start"
          dominantBaseline="middle"
          fill="var(--color-text-quaternary)"
          fontSize="9"
          fontFamily="var(--font-mono)"
          opacity={0.7}
        >
          {r.toFixed(2)}
        </text>
      ))}

      {euMeanPath && (
        <path
          d={euMeanPath}
          fill="var(--color-chart-border)"
          fillOpacity={0.14}
          stroke="var(--color-chart-label)"
          strokeWidth={1}
          strokeDasharray="3 3"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      )}

      {comparePath && (
        <path
          d={comparePath}
          fill="var(--color-chart-label)"
          fillOpacity={0.12}
          stroke="var(--color-chart-line-secondary)"
          strokeWidth={1.4}
          strokeDasharray="4 3"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      )}

      {overlayPaths.map((ov, i) => (
        <path
          key={ov.label}
          d={ov.path}
          fill={ov.color}
          fillOpacity={0.10}
          stroke={ov.color}
          strokeWidth={1.4}
          strokeDasharray={i === 0 ? "4 3" : i === 1 ? "6 3" : "2 3"}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}

      <path
        d={primaryPath}
        fill="var(--color-accent)"
        fillOpacity={hoveredAxis !== null ? 0.18 : 0.35}
        stroke="var(--color-accent)"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />

      {hoveredAxis !== null && resolvedAxes[hoveredAxis]?.value != null && (
        <line
          x1={vbCenterX}
          y1={vbCenterY}
          x2={polarToXY(resolvedAxes[hoveredAxis].value!, hoveredAxis).x}
          y2={polarToXY(resolvedAxes[hoveredAxis].value!, hoveredAxis).y}
          stroke="var(--color-accent)"
          strokeWidth={2.5}
          strokeOpacity={0.45}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      )}

      {resolvedAxes.map((axis, i) => {
        if (axis.value === null) return null;
        const p = polarToXY(axis.value, i);
        const isHovered = hoveredAxis === i;
        return (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={isHovered ? DATA_POINT_RADIUS + 1 : DATA_POINT_RADIUS}
            fill="var(--color-accent)"
            stroke="var(--color-surface-primary)"
            strokeWidth={isHovered ? 1.5 : 1}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}

      {compareAxes && compareAxes.length > 0 && compareAxes.map((axis, i) => {
        if (axis?.value == null) return null;
        const p = polarToXY(axis.value, i);
        return (
          <circle
            key={`cmp-${i}`}
            cx={p.x}
            cy={p.y}
            r={DATA_POINT_RADIUS - 0.5}
            fill="var(--color-chart-label)"
            stroke="var(--color-surface-primary)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}

      {resolvedAxes.map((axis, i) => {
        const labelPoint = polarToXY(LABEL_OFFSET, i);
        const lines = wrapLabel(axis.label);
        const lineCount = lines.length;
        const startDy = -((lineCount - 1) * LABEL_LINE_HEIGHT) / 2;

        const angle = angleStep * i - Math.PI / 2;
        const cos = Math.cos(angle);
        let textAnchor: "start" | "middle" | "end" = "middle";
        if (cos > 0.1) {
          textAnchor = "start";
        } else if (cos < -0.1) {
          textAnchor = "end";
        }

        const dimmed = hoveredAxis !== null && hoveredAxis !== i;

        return (
          <text
            key={i}
            x={labelPoint.x}
            y={labelPoint.y}
            textAnchor={textAnchor}
            dominantBaseline="middle"
            fill="var(--color-text-secondary)"
            fontSize={LABEL_FONT_SIZE}
            fontFamily="var(--font-sans)"
            fontWeight="500"
            opacity={dimmed ? 0.4 : 1}
          >
            {lines.map((line, li) => (
              <tspan
                key={li}
                x={labelPoint.x}
                dy={li === 0 ? startDy : LABEL_LINE_HEIGHT}
              >
                {line}
              </tspan>
            ))}
          </text>
        );
      })}

      {/* Transparent wedges go last so they sit on top and receive hover, touch and click. */}
      <defs>
        <style>{`
          .radar-wedge:focus-visible {
            outline: 2px solid var(--color-accent);
            outline-offset: -2px;
          }
        `}</style>
      </defs>
      {resolvedAxes.map((axis, i) => (
        <path
          key={`wedge-${i}`}
          className="radar-wedge"
          d={buildWedge(i, n, vbCenterX, vbCenterY, wedgeReach)}
          fill="transparent"
          cursor={countryCode ? "pointer" : "default"}
          role="button"
          tabIndex={countryCode ? 0 : -1}
          aria-label={`${axis.label}: ${fmtScore(axis.value)}`}
          onMouseEnter={() => handleAxisHover(i)}
          onMouseMove={handleAxisMove}
          onMouseLeave={handleAxisLeave}
          onTouchStart={(e) => handleAxisTouch(e, i)}
          onClick={() => handleAxisClick(i)}
          onKeyDown={(e) => handleAxisKeyDown(e, i)}
          onFocus={() => handleAxisHover(i)}
          onBlur={handleAxisLeave}
        />
      ))}

      {hasLegend && (
        <g>
          {label && (
            <g>
              <line x1={MARGIN} y1={legendY} x2={MARGIN + 14} y2={legendY} stroke="var(--color-accent)" strokeWidth={1.8} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <text x={MARGIN + 19} y={legendY + 3} fill="var(--color-text-secondary)" fontSize="8" fontFamily="var(--font-sans)" fontWeight="500">{label}</text>
            </g>
          )}
          {euMean && (
            <g>
              <line x1={MARGIN} y1={legendY + 14} x2={MARGIN + 14} y2={legendY + 14} stroke="var(--color-chart-label)" strokeWidth={1} strokeDasharray="3 3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <text x={MARGIN + 19} y={legendY + 17} fill="var(--color-text-tertiary)" fontSize="8" fontFamily="var(--font-sans)">Cohort Mean</text>
            </g>
          )}
          {compareLabel && (
            <g>
              <line x1={MARGIN + 110} y1={legendY} x2={MARGIN + 124} y2={legendY} stroke="var(--color-chart-label)" strokeWidth={1.2} strokeDasharray="4 3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <text x={MARGIN + 129} y={legendY + 3} fill="var(--color-text-tertiary)" fontSize="8" fontFamily="var(--font-sans)">{compareLabel}</text>
            </g>
          )}
          {overlayPaths.map((ov, i) => (
            <g key={ov.label}>
              <line x1={MARGIN + i * 100} y1={legendY + 14} x2={MARGIN + i * 100 + 14} y2={legendY + 14} stroke={ov.color} strokeWidth={1.2} strokeDasharray="4 3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <text x={MARGIN + i * 100 + 19} y={legendY + 17} fill="var(--color-text-tertiary)" fontSize="8" fontFamily="var(--font-sans)">{ov.label}</text>
            </g>
          ))}
        </g>
      )}
    </svg>
  );

  return (
    <>
      {svg}
      {tooltipData && (
        <RadarTooltip
          data={tooltipData}
          mouseX={mousePos.x}
          mouseY={mousePos.y}
        />
      )}
    </>
  );
});

RadarChart.displayName = "RadarChart";

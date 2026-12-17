"use client";

import { memo } from "react";
import { formatScore, formatDelta } from "@/lib/presentation";

/**
 * Horizontal bar for score minus mean, centered at zero.
 * Styled after IMF Article IV consultation charts.
 */

interface DeviationBarProps {
  label: string;
  score: number | null;
  mean: number | null;
  /** Deviation at which the bar reaches the edge; larger values are clamped (default 0.3) */
  maxDev?: number;
  href?: string;
}

export const DeviationBar = memo(function DeviationBar({
  label,
  score,
  mean,
  maxDev = 0.3,
  href,
}: DeviationBarProps) {
  if (score === null || mean === null) {
    return (
      <div className="flex flex-col gap-1 border-b border-border-subtle py-2.5 md:flex-row md:items-center md:gap-3">
        <span className="shrink-0 text-[14px] text-text-tertiary md:w-32">
          {label}
        </span>
        <div className="h-5 flex-1 bg-surface-tertiary" />
        <span className="w-16 shrink-0 text-right font-mono text-[13px] tabular-nums text-text-quaternary">
          —
        </span>
      </div>
    );
  }

  const dev = score - mean;
  const clampedDev = Math.max(-maxDev, Math.min(maxDev, dev));
  const pct = (Math.abs(clampedDev) / maxDev) * 50;
  const isAbove = dev >= 0;

  const LabelTag = href ? "a" : "span";

  return (
    <div className="flex flex-col gap-1 border-b border-border-subtle py-2.5 md:flex-row md:items-center md:gap-3">
      <LabelTag
        {...(href ? { href } : {})}
        className={`min-h-[44px] shrink-0 text-[14px] font-medium leading-tight md:min-h-0 md:w-32 flex items-center ${
          href
            ? "text-text-secondary hover:text-link"
            : "text-text-secondary"
        }`}
      >
        {label}
      </LabelTag>
      <div className="relative h-5 flex-1 bg-surface-tertiary">
        <div className="absolute left-1/2 top-0 h-full w-px bg-border-secondary" />
        <div
          className={`absolute top-0.5 bottom-0.5 ${
            isAbove ? "bg-deviation-positive/40" : "bg-deviation-negative/40"
          }`}
          style={
            isAbove
              ? { left: "50%", width: `${pct}%` }
              : { right: "50%", width: `${pct}%` }
          }
        />
      </div>
      <div className="flex items-center justify-end gap-3 md:contents">
        <span className="w-16 shrink-0 text-right font-mono text-[13px] tabular-nums text-text-secondary">
          {formatScore(score)}
        </span>
        <span
          className={`w-16 shrink-0 text-right font-mono text-[12px] tabular-nums ${
            isAbove ? "text-deviation-positive" : "text-deviation-negative"
          }`}
        >
          {formatDelta(dev)}
        </span>
      </div>
    </div>
  );
});

DeviationBar.displayName = "DeviationBar";

interface DeviationBarChartProps {
  items: {
    label: string;
    score: number | null;
    href?: string;
  }[];
  mean: number | null;
  maxDev?: number;
}

export const DeviationBarChart = memo(function DeviationBarChart({
  items,
  mean,
  maxDev = 0.3,
}: DeviationBarChartProps) {
  return (
    <div>
      <div className="hidden border-b border-border-primary py-2 text-[10px] font-medium uppercase tracking-[0.12em] text-text-quaternary md:flex md:items-center md:gap-3">
        <span className="w-32 shrink-0">Axis</span>
        <div className="flex flex-1 justify-between px-1">
          <span>−{maxDev.toFixed(2)}</span>
          <span>EU Mean</span>
          <span>+{maxDev.toFixed(2)}</span>
        </div>
        <span className="w-16 shrink-0 text-right">Score</span>
        <span className="w-16 shrink-0 text-right">Δ Mean</span>
      </div>
      {items.map((item) => (
        <DeviationBar
          key={item.label}
          label={item.label}
          score={item.score}
          mean={mean}
          maxDev={maxDev}
          href={item.href}
        />
      ))}
    </div>
  );
});

DeviationBarChart.displayName = "DeviationBarChart";

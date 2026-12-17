"use client";

import { useEffect, useRef, useState, useCallback } from "react";

interface Dimensions {
  readonly width: number;
  readonly height: number;
}

const FALLBACK: Dimensions = { width: 960, height: 540 } as const;

/**
 * Track an element's size with ResizeObserver.
 *
 * @returns `[ref, dimensions]`. Attach `ref` to the container.
 *
 * Starts from a non-zero fallback so SVGs never render at zero size, only
 * updates state when the size changes, batches measurements with rAF to
 * avoid layout thrash, and does nothing on the server.
 */
export function useResizeObserver<
  T extends HTMLElement = HTMLDivElement,
>(): [React.RefObject<T | null>, Dimensions] {
  const ref = useRef<T | null>(null);
  const [dims, setDims] = useState<Dimensions>(FALLBACK);
  const rafRef = useRef<number>(0);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (w > 0 && h > 0) {
      setDims((prev) => {
        if (prev.width === w && prev.height === h) return prev;
        return { width: w, height: h };
      });
    }
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof ResizeObserver === "undefined") return;

    measure();

    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(measure);
    });

    observer.observe(el);

    return () => {
      cancelAnimationFrame(rafRef.current);
      observer.disconnect();
    };
  }, [measure]);

  return [ref, dims];
}

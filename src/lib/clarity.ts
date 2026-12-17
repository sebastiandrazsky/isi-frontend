"use client";

import { useEffect } from "react";

const PROJECT_ID = "vhg0bs7xjn";

let initialized = false;

/**
 * Microsoft Clarity, production builds only. Skipped under Do Not Track or
 * when offline. The import is dynamic so the script never loads when skipped,
 * and every failure is ignored because analytics is non-critical.
 */
function useClarity() {
  useEffect(() => {
    if (initialized) return;
    if (typeof window === "undefined") return;
    if (process.env.NODE_ENV !== "production") return;
    if (navigator.doNotTrack === "1") return;
    if (!navigator.onLine) return;

    // Defer until after hydration + initial paint
    const init = () => {
      if (initialized) return;
      import("@microsoft/clarity")
        .then((mod) => {
          const Clarity = mod.default ?? mod;
          try {
            Clarity.init(PROJECT_ID);
            initialized = true;
            Clarity.identify("anonymous", undefined, window.location.pathname);
          } catch {
            // Blocked by an ad blocker or the network. Ignore.
          }
        })
        .catch(() => {
          // Script failed to load. Ignore.
        });
    };

    if (document.readyState === "complete") {
      init();
    } else {
      window.addEventListener("load", init, { once: true });
      return () => window.removeEventListener("load", init);
    }
  }, []);
}

export function ClarityAnalytics() {
  useClarity();
  return null;
}

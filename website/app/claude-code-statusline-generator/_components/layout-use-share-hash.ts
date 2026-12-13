"use client";

import { useEffect, useEffectEvent } from "react";
import { parseShareHash, type SharedSetup } from "./layout-share-hash";
import { prefersReducedMotion } from "./picker-motion";

export const GENERATOR_ID = "generator";
const WRITE_DELAY_MS = 250;

export function shareUrl(hash: string) {
  return `${window.location.origin}${window.location.pathname}#${hash}`;
}

function writeHash(hash: string) {
  const current = window.location.hash.slice(1);
  if (hash === current) return;
  if (!hash && !parseShareHash(current)) return;
  const { pathname, search } = window.location;
  window.history.replaceState(null, "", `${pathname}${search}${hash ? `#${hash}` : ""}`);
}

function scrollToGenerator(behavior: ScrollBehavior) {
  requestAnimationFrame(() => {
    document.getElementById(GENERATOR_ID)?.scrollIntoView({ behavior, block: "start" });
  });
}

let firstLoadDone = false;

const isFirstMountAfterReload = () => {
  if (firstLoadDone) return false;
  window.setTimeout(() => {
    firstLoadDone = true;
  });
  const entry = performance.getEntriesByType("navigation")[0] as
    | PerformanceNavigationTiming
    | undefined;
  return entry?.type === "reload";
};

export function useShareHash(hash: string, apply: (setup: SharedSetup) => void) {
  const writeLatest = useEffectEvent(() => writeHash(hash));

  const restore = useEffectEvent((behavior: ScrollBehavior | null) => {
    const setup = parseShareHash(window.location.hash);
    if (!setup) return;
    apply(setup);
    window.setTimeout(() => writeLatest(), WRITE_DELAY_MS);
    if (behavior) scrollToGenerator(behavior);
  });

  useEffect(() => {
    const onHashChange = () => {
      const anchored = document.getElementById(window.location.hash.slice(1)) !== null;
      restore(anchored ? null : prefersReducedMotion() ? "instant" : "smooth");
    };
    restore(isFirstMountAfterReload() ? null : "instant");
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => writeHash(hash), WRITE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [hash]);
}

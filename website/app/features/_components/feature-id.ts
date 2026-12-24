import { FEATURES_PATH } from "@/lib/links";
import { slugify } from "@/lib/slug";

export const OPEN_SEARCH_EVENT = "features:open-search";
export const REVEAL_EVENT = "features:reveal";

export function featureId(title: string) {
  return `f-${slugify(title)}`;
}

// A page of its own that a shared link can preview, which then lands on the
// feature here.
export function featureSharePath(title: string) {
  return `${FEATURES_PATH}/${slugify(title)}`;
}

export function openFeatureSearch(query = "") {
  window.dispatchEvent(new CustomEvent(OPEN_SEARCH_EVENT, { detail: query }));
}

// Opens an area fully: its fold on a phone, and its list past the first few.
export function revealArea(areaId: string) {
  window.dispatchEvent(new CustomEvent(REVEAL_EVENT, { detail: areaId }));
}

// Unfolds the feature's list if it sits past the fold, then brings it into
// view and rings it, so a search result or a shared #f- link lands on it.
export function jumpToFeature(id: string, areaId: string, smooth: boolean) {
  revealArea(areaId);
  const target = document.getElementById(id);
  if (!target) return;
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  requestAnimationFrame(() => {
    target.scrollIntoView({
      block: "center",
      behavior: smooth && !reduceMotion ? "smooth" : "auto",
    });
    target.removeAttribute("data-flash");
    void target.offsetWidth;
    target.setAttribute("data-flash", "");
    window.setTimeout(() => target.removeAttribute("data-flash"), 2200);
  });
}

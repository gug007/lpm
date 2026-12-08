import { useSyncExternalStore } from "react";

// The light or dark the page wears, as `applyTheme` last set it.
export function pageTheme(): "light" | "dark" {
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}

function onPageThemeChange(notify: () => void): () => void {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

export function usePageTheme(): "light" | "dark" {
  return useSyncExternalStore(onPageThemeChange, pageTheme);
}

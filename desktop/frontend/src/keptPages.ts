import { CloseBrowser, KeepBrowsers } from "../bridge/commands";
import { EventsOn } from "../bridge/runtime";
import { forgetBrowserStartUrl } from "./browserStartUrls";
import { browserTabIds, forgetPageTabs } from "./pageTabs";
import { useBrowserUrls } from "./store/browserUrls";
import { useBrowserWidths } from "./store/browserWidths";
import { usePageErrorCounts } from "./store/pageErrors";
import { tabIsBack, unlessTabIsBack } from "./tabHandover";

// The pages browser tabs had open when the main window reloaded, by tab id. They
// wait out of sight (leftover_pages.rs) until their tab is back, which is only
// once its project is opened.
const kept = new Map<string, string>();
let stopFollowing: (() => void) | null = null;

/** Finds the pages a reload left open, closing those no tab will come back for. */
export async function findKeptPages(): Promise<void> {
  const urls = await KeepBrowsers(browserTabIds()).catch(() => null);
  for (const [id, url] of Object.entries(urls ?? {})) kept.set(id, url);
  if (kept.size === 0 || stopFollowing) return;
  stopFollowing = EventsOn("browser-url-changed", (p?: { id: string; url: string }) => {
    if (p && kept.has(p.id)) kept.set(p.id, p.url);
  });
}

/** The address the tab's page is at, or undefined when it has none open. */
export function keptPageUrl(id: string): string | undefined {
  const url = kept.get(id) ?? useBrowserUrls.getState().urls[id];
  return url === "about:blank" ? "" : url;
}

/** The tab has its page back, and follows it from here. */
export function keptPageTaken(id: string): void {
  tabIsBack(id);
  kept.delete(id);
  if (kept.size > 0) return;
  stopFollowing?.();
  stopFollowing = null;
}

/** The tab is down, and its page closes unless the tab is right back. */
export function letPageGo(id: string): void {
  unlessTabIsBack(id, () => {
    CloseBrowser(id).catch(() => {});
    useBrowserUrls.getState().clear(id);
    forgetPage(id);
  });
}

/** Closes the pages of a project that's gone, whose tabs won't be back. */
export function closeProjectPages(projectName: string): void {
  for (const id of browserTabIds(projectName)) {
    CloseBrowser(id).catch(() => {});
    keptPageTaken(id);
    forgetPage(id);
  }
  forgetPageTabs(projectName);
}

function forgetPage(id: string): void {
  forgetBrowserStartUrl(id);
  useBrowserWidths.getState().setWidth(id, null);
  usePageErrorCounts.getState().setCount(id, 0);
}

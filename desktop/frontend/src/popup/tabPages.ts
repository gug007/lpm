import { useEffect } from "react";
import { PopupViewClose } from "../../bridge/commands";
import { usePageErrorCounts } from "../store/pageErrors";
import { tabIsBack, unlessTabIsBack } from "../tabHandover";
import type { PopupContent, PopupTheme } from "./popupTypes";
import type { Rect } from "./useFollowRect";

// What each app's tab has on show, by tab id. A tab drawn anew in another pane
// finds it here, so its page carries on where it was instead of starting over.

export interface TabPage {
  /** The native page's id (see popup_view.rs). */
  id: string;
  html: string;
  base: string | undefined;
  mode: PopupTheme["mode"];
  /** The size it last had on screen. */
  size: Rect;
  /** Settles once the page is open, or with why it isn't. */
  ready: Promise<void>;
  /** Set once the page is to start over: the next one doesn't carry it on. */
  over?: boolean;
}

type Look = Pick<TabPage, "html" | "base" | "mode">;

const pages = new Map<string, TabPage>();
const contents = new Map<string, PopupContent>();

const pageKey = (tabId: string) => `page:${tabId}`;
const contentKey = (tabId: string) => `content:${tabId}`;

export function tabPage(tabId: string): TabPage | undefined {
  return pages.get(tabId);
}

export function keepTabPage(tabId: string, page: TabPage): void {
  pages.set(tabId, page);
}

/** The page the tab already has open, unless it should look different now:
 *  then that one closes, for a new one to take its place. */
export function takeTabPage(tabId: string, look: Look): TabPage | null {
  tabIsBack(pageKey(tabId));
  const page = pages.get(tabId);
  if (!page) return null;
  if (!page.over && page.html === look.html && page.base === look.base && page.mode === look.mode) return page;
  closeTabPage(tabId, page);
  return null;
}

export function startTabPageOver(tabId: string): void {
  const page = pages.get(tabId);
  if (page) page.over = true;
}

export function letTabPageGo(tabId: string, page: TabPage): void {
  pages.set(tabId, page);
  unlessTabIsBack(pageKey(tabId), () => closeTabPage(tabId, page));
}

function closeTabPage(tabId: string, page: TabPage) {
  pages.delete(tabId);
  usePageErrorCounts.getState().setCount(`popup-${page.id}`, 0);
  void PopupViewClose(page.id).catch(() => {});
}

export function tabContent(tabId: string): PopupContent | null {
  return contents.get(tabId) ?? null;
}

export function useKeptTabContent(tabId: string, content: PopupContent | null): void {
  useEffect(() => {
    if (content) contents.set(tabId, content);
  }, [tabId, content]);
  useEffect(() => {
    tabIsBack(contentKey(tabId));
    return () => unlessTabIsBack(contentKey(tabId), () => contents.delete(tabId));
  }, [tabId]);
}

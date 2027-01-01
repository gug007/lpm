import type { AskPage } from "../components/browser/useFindOnPage";

// Formats this build draws; another a config names asks for a newer lpm.
export const SHOWN_FORMATS = new Set(["html"]);

// Which of an action's pages: the card under its button, or its app's tab.
export type PopupView = "popup" | "tab";

// Why a page couldn't be made: the command or the file behind it, how the
// command ended, and what it said.
export interface PageFailure {
  source: string;
  command: boolean;
  // "exited with 1"; empty for a file.
  ended: string;
  said: string;
}

// What `action_popup` and `action_app` answer: the page and the data its
// command printed, or the words shown instead (see src-tauri/src/popup_content.rs).
export interface PopupContent {
  // Seconds between refreshes while the card is open; 0 only when it opens.
  refresh: number;
  html?: string;
  // The page's file on the machine that made it, for its own files beside it.
  file?: string;
  data: unknown;
  text?: string;
  dataError?: string;
  error?: string;
  // `error` in parts, when the page's command or file is what failed. Missing
  // for a page that waits to be allowed, or from an older lpm.
  failed?: PageFailure;
  // When the page and data were made, in Unix milliseconds.
  updatedAt: number;
  // Older than the config's `cache`: shown while it's made again.
  stale?: boolean;
  // Why the last run failed while the last good result is shown.
  refreshError?: string;
}

export type PopupColor = "bg" | "surface" | "text" | "muted" | "border" | "accent" | "green" | "red" | "amber";

export interface PopupTheme {
  mode: "dark" | "light";
  colors: Record<PopupColor, string>;
}

// What the page reads as `window.lpm` (and gets again on each refresh).
export interface PopupPayload {
  data: unknown;
  text: string;
  error: string;
  theme: PopupTheme;
  project: string;
  action: string;
  view: PopupView;
  // Where a page in a webview of its own posts what it asks (see popup_page.rs).
  post?: string;
}

// How a mini app's page is asked to find text.
export interface PageFinder {
  ask: AskPage;
  // The page's webview, which says when Find is pressed on it.
  label?: string;
}

// A popup page as a frame draws it.
export interface PopupPageProps {
  html: string;
  // Where the page's own files resolve from.
  base?: string;
  payload: PopupPayload;
  // A card's page has the config's size; an app's fills its tab.
  width: number | "100%";
  height: number | "100%";
  // An app's page, when its tab is in view with nothing drawn over it. A page
  // out of view keeps running, parked off screen.
  shown?: boolean;
  // An app's tab, whose page outlives the tab being drawn anew (see tabPages.ts).
  tabId?: string;
  // What the page is called where its errors are listed; only an app's are.
  name?: string;
  // Told the id its errors are kept under while it's open (see browser_errors.rs).
  onErrorsId?: (id: string | null) => void;
  // Given the way to find text on an app's page while it's open.
  onFinder?: (finder: PageFinder | null) => void;
  // Find pressed on a framed app's page.
  onFind?: () => void;
  onFailure: (message: string) => void;
  // The page's `lpm.refresh()`.
  onRefresh?: () => void;
}

// What a refresh hands a page that's already open.
export function pushOf(payload: PopupPayload) {
  return { data: payload.data, text: payload.text, error: payload.error };
}

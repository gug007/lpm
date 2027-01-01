import { useState } from "react";
import { useHtmlPreviewSrc } from "../components/htmlPreview";
import { IS_MIRROR_WINDOW } from "../mirror";
import { isLinux } from "../platform";
import { InlinePopupFrame } from "./InlinePopupFrame";
import { NativePopupFrame } from "./NativePopupFrame";
import type { PopupPageProps } from "./popupTypes";
import { tabPage } from "./tabPages";

declare global {
  interface Window {
    // The browser demo, which has no webview of its own to lay over the app.
    __LPM_INLINE_PAGES__?: boolean;
  }
}

// macOS and Windows draw the page in a webview of its own over the frame.
// Linux has no webview over the app, and the webview belongs to the main
// window, so a project's own window draws the page in its frame too.
export function drawsInFrame(): boolean {
  return isLinux || IS_MIRROR_WINDOW || !!window.__LPM_INLINE_PAGES__;
}

// A popup page, with its own files beside it when it has a file on this Mac.
export function PopupFrame({ file, ...page }: Omit<PopupPageProps, "base"> & { file?: string }) {
  const asked = useHtmlPreviewSrc(file);
  // A tab drawn anew takes its page back at once, so it can't wait to be told
  // again where that page's files are.
  const [before] = useState(() => (page.tabId ? tabPage(page.tabId) : undefined));
  const base = asked === undefined && before?.html === page.html ? (before.base ?? null) : asked;
  if (base === undefined) return <div style={{ width: page.width, height: page.height }} />;
  const Frame = drawsInFrame() ? InlinePopupFrame : NativePopupFrame;
  return <Frame {...page} base={base ?? undefined} />;
}

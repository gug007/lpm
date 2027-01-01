import { useCallback, useEffect, useMemo, useRef } from "react";
import { BrowserOpenURL } from "../../bridge/runtime";
import { useEventListener } from "../hooks/useEventListener";
import { FramedFinder, isFindPress } from "./pageFinder";
import { appDocument, popupDocument } from "./popupDocument";
import type { PopupPageProps } from "./popupTypes";
import { usePageAsks } from "./usePageAsks";
import { useFramedErrors } from "./useFramedErrors";
import { usePagePayload } from "./usePagePayload";

// WebKit tells a page nothing about an error in a frame's `srcdoc`, not even its
// message, while one with an address of its own hears all of it.
function pageAddress(doc: string): string {
  let bytes = "";
  for (const byte of new TextEncoder().encode(doc)) bytes += String.fromCharCode(byte);
  return `data:text/html;charset=utf-8;base64,${btoa(bytes)}`;
}

// The page in a sandboxed frame, where there's no webview to lay over the app:
// Linux (see browser.rs), and a project's own window.
export function InlinePopupFrame({
  html,
  base,
  payload,
  width,
  height,
  name,
  onErrorsId,
  onFinder,
  onFind,
  onRefresh,
}: PopupPageProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const push = useCallback((next: unknown) => {
    frameRef.current?.contentWindow?.postMessage({ lpmPopup: next }, "*");
  }, []);
  const first = usePagePayload(html, base, payload, push);
  const inTab = first.view === "tab";
  const nameRef = useRef(name);
  nameRef.current = name;
  const doc = useMemo(
    () =>
      inTab
        ? pageAddress(appDocument(html, first, { base, name: nameRef.current ?? "", framed: true }).doc)
        : popupDocument(html, first, base),
    [html, first, base, inTab],
  );
  const onReport = useFramedErrors(frameRef, inTab, onErrorsId);
  const onAsk = usePageAsks(onRefresh);
  const finder = useMemo(() => new FramedFinder(() => frameRef.current?.contentWindow), []);

  useEffect(() => {
    if (!inTab) return;
    onFinder?.({ ask: finder.ask });
    return () => onFinder?.(null);
  }, [inTab, finder, onFinder]);

  // The frame can't open a window, so `lpm.open` and its links ask here, as
  // its runs and refreshes do.
  useEventListener("message", (event: MessageEvent) => {
    const page = frameRef.current?.contentWindow;
    if (!page || event.source !== page) return;
    const url = (event.data as { lpmOpen?: unknown } | null)?.lpmOpen;
    if (typeof url === "string" && /^https?:\/\//i.test(url)) BrowserOpenURL(url);
    if (onReport(event.data) || finder.hear(event.data)) return;
    if (isFindPress(event.data)) {
      if (document.activeElement === frameRef.current) onFind?.();
      return;
    }
    onAsk(event.data, (reply) => page.postMessage({ lpmReply: reply }, "*"));
  });

  return (
    <iframe
      ref={frameRef}
      title="Action popup"
      {...(inTab ? { src: doc } : { srcDoc: doc })}
      sandbox="allow-scripts"
      style={{ width, height }}
      className="block border-0 bg-transparent"
    />
  );
}

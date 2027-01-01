import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FindInBrowser,
  PopupViewClose,
  PopupViewOpen,
  PopupViewPlace,
  PopupViewPush,
  PopupViewReply,
} from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { toWindowPoints, useInterfaceZoom } from "../interfaceZoom";
import { useLivePage } from "../pageHoles/useLivePage";
import { isWindows } from "../platform";
import { appDocument, popupDocument } from "./popupDocument";
import { hexColor } from "./popupTheme";
import type { PopupPageProps } from "./popupTypes";
import { keepTabPage, letTabPageGo, takeTabPage, type TabPage } from "./tabPages";
import { useFollowRect, type Rect } from "./useFollowRect";
import { usePageAsks } from "./usePageAsks";
import { usePagePayload } from "./usePagePayload";

// Where an app's page waits while its tab is out of view (see browser.rs).
const PARKED = -32000;
// WebView2 only routes a custom scheme as http://<scheme>.localhost/. A page
// posts to its own id there, which a frame inside it can't read.
const PAGE_POST = isWindows ? "http://lpm-page.localhost/" : "lpm-page://localhost/";

function parked(size: Rect): Rect {
  return { ...size, x: PARKED, y: PARKED };
}

// The page in a webview of its own laid over this frame (macOS and Windows), so
// a page that hangs or crashes can't take the app with it.
export function NativePopupFrame({
  html,
  base,
  payload,
  width,
  height,
  shown: active = true,
  tabId,
  name,
  onErrorsId,
  onFinder,
  onFailure,
  onRefresh,
}: PopupPageProps) {
  const holeRef = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState<string | null>(null);
  // The size the page last had on screen, kept while it's parked.
  const sizeRef = useRef<Rect | null>(null);
  const push = useMemo(
    () =>
      opened
        ? (next: unknown) => void PopupViewPush(opened, JSON.stringify(next)).catch(() => {})
        : null,
    [opened],
  );
  const first = usePagePayload(html, base, payload, push);
  const onAsk = usePageAsks(onRefresh);
  // A card's page is part of a popup, which nothing opens over.
  const inTab = first.view === "tab";
  const page = useLivePage(inTab && opened ? `popup-${opened}` : null, holeRef, active);
  const shown = inTab ? page.shown : active;
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const nameRef = useRef(name);
  nameRef.current = name;

  useEffect(() => {
    if (!opened || !inTab) return;
    const label = `popup-${opened}`;
    onErrorsId?.(label);
    onFinder?.({ label, ask: (query, step, stay) => FindInBrowser(label, query, step, stay) });
    return () => {
      onErrorsId?.(null);
      onFinder?.(null);
    };
  }, [opened, inTab, onErrorsId, onFinder]);

  useEffect(() => {
    const hole = holeRef.current;
    if (!hole) return;
    const r = hole.getBoundingClientRect();
    const rect = { x: r.left, y: r.top, width: r.width, height: r.height };
    const look = { html, base, mode: first.theme.mode };
    const before = tabId ? takeTabPage(tabId, look) : null;
    sizeRef.current = before && rect.width === 0 ? before.size : rect;
    // A tab's page outlives the cards that open while it's up (see popup_view.rs).
    const id =
      before?.id ?? (first.view === "tab" ? "tab-" : "") + crypto.randomUUID().replace(/-/g, "").slice(0, 24);
    let live = true;
    // A page that never finishes loading (its script stuck) is closed by the app.
    const offFailed = EventsOn("popup-view-failed", (failed?: { id?: string; error?: string }) => {
      if (failed?.id === id) onFailure(failed.error ?? "The page stopped loading.");
    });
    const offAsked = EventsOn("popup-view-message", (asked?: { id?: string; message?: unknown }) => {
      if (asked?.id !== id) return;
      onAsk(asked.message, (reply) => void PopupViewReply(id, JSON.stringify(reply)).catch(() => {}));
    });
    const open = () => {
      const payload = { ...first, post: PAGE_POST + id };
      const { doc, origin } =
        first.view === "tab"
          ? appDocument(html, payload, { base, name: nameRef.current ?? "", framed: false })
          : { doc: popupDocument(html, payload, base), origin: null };
      const at = toWindowPoints(shownRef.current ? rect : parked(rect));
      return PopupViewOpen(id, doc, at, hexColor(first.theme.colors.bg), origin);
    };
    const ready = before?.ready ?? open();
    const held: TabPage = { id, ...look, size: rect, ready };
    if (tabId) keepTabPage(tabId, held);
    ready.then(
      () => live && setOpened(id),
      (err: unknown) => live && onFailure(`Couldn't open the page: ${err}`),
    );
    return () => {
      live = false;
      offFailed();
      offAsked();
      setOpened(null);
      if (tabId) letTabPageGo(tabId, { ...held, size: sizeRef.current ?? rect });
      else void PopupViewClose(id).catch(() => {});
    };
  }, [tabId, html, base, first, onFailure, onAsk]);

  useEffect(() => {
    if (opened && !shown && sizeRef.current) {
      void PopupViewPlace(opened, toWindowPoints(parked(sizeRef.current))).catch(() => {});
    }
  }, [opened, shown]);

  const follow = useCallback(
    (rect: Rect) => {
      if (!opened || !shown || rect.width === 0 || rect.height === 0) return;
      sizeRef.current = rect;
      void PopupViewPlace(opened, toWindowPoints(rect)).catch(() => {});
    },
    [opened, shown],
  );
  useFollowRect(holeRef, follow);
  // A new interface size moves the page under the same box.
  const zoom = useInterfaceZoom((s) => s.zoom);
  const zoomRef = useRef(zoom);
  useEffect(() => {
    if (zoomRef.current === zoom) return;
    zoomRef.current = zoom;
    if (sizeRef.current) follow(sizeRef.current);
  }, [zoom, follow]);

  return (
    <div ref={holeRef} style={{ width, height, background: page.backing }}>
      {page.still && <img src={page.still} alt="" className="h-full w-full" />}
    </div>
  );
}

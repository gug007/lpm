// Runtime shim (events / open-url / window drag / file-drop), backed by
// @tauri-apps/api. Keeps the frontend files that import from this path working
// through a single stable surface.
import { listen, emit } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { openUrl } from "@tauri-apps/plugin-opener";
import { subscribePeerGlobalEvent, GLOBAL_PEER_EVENTS } from "../src/peer/route";
import { isMac, isWindows } from "../src/platform";
import { interfaceZoom } from "../src/interfaceZoom";
import { installWebviewGuards } from "../src/webviewGuards";
import { keepTauriCallbackIdsUnique } from "../src/tauriCallbackIds";
import { linkNotOpened } from "../src/linkNotOpened";

// Tauri's listen() is async (returns Promise<UnlistenFn>) but callers expect a
// synchronous unsubscribe, so bridge the race: if unsubscribed before the
// listener attaches, tear it down as soon as it does.
function listenLocal(eventName, callback) {
  let unlisten = null;
  let cancelled = false;
  listen(eventName, (event) => callback(event.payload)).then((fn) => {
    if (cancelled) fn();
    else unlisten = fn;
  });
  return () => {
    cancelled = true;
    if (unlisten) unlisten();
  };
}

// A subscription to a forwarded global event also taps every connected peer's
// wrapper stream so a remote project reacts exactly like a local one; other
// events (including the prefixed pty-output-*/pty-exit-* streams the client
// re-emits directly) need no peer handling.
export function EventsOn(eventName, callback) {
  const off = listenLocal(eventName, callback);
  if (!GLOBAL_PEER_EVENTS.has(eventName)) return off;
  const offPeer = subscribePeerGlobalEvent(eventName, callback);
  return () => {
    off();
    offPeer();
  };
}

// EventsOn that resolves once the local listener is attached, for a caller that
// must not miss an event emitted by the command it is about to run.
export async function EventsOnReady(eventName, callback) {
  const off = await listen(eventName, (event) => callback(event.payload));
  if (!GLOBAL_PEER_EVENTS.has(eventName)) return off;
  const offPeer = subscribePeerGlobalEvent(eventName, callback);
  return () => {
    off();
    offPeer();
  };
}

export function EventsEmit(eventName, data) {
  void emit(eventName, data);
}

export function BrowserOpenURL(url) {
  openUrl(url).catch(() => linkNotOpened(url));
}

export async function WindowGetSize() {
  const win = getCurrentWindow();
  const [phys, scale] = await Promise.all([win.innerSize(), win.scaleFactor()]);
  const sf = scale || 1;
  return { w: Math.round(phys.width / sf), h: Math.round(phys.height / sf) };
}

// File drop bridge. Tauri delivers native drag/drop via the webview's
// onDragDropEvent; re-publish it as the `app:*` CustomEvents the drag
// overlay listens for, and invoke the registered drop handler. Despite the
// PhysicalPosition type, wry's macOS handler reports draggingLocation() in
// AppKit points (CSS pixels) without applying the backing scale factor, so
// the coordinates are already what elementFromPoint() wants — do NOT divide
// by devicePixelRatio (doing so halved hit-tests on Retina, pulling drops
// toward the top-left so the terminal's left/top edges silently missed).
// WebKitGTK reports logical pixels too; only WebView2 hands over physical
// client pixels, which need the scale taken out.
let fileDropHandler = null;
let dragSubscribed = false;

// A drop's position as a page point. Windows reports physical pixels, and its
// devicePixelRatio already holds the interface size; elsewhere the position is
// in window points, which the interface size zooms the page past.
function toLogical(position) {
  if (!position) return { x: 0, y: 0 };
  const scale = isWindows ? window.devicePixelRatio || 1 : interfaceZoom();
  return { x: Math.round(position.x / scale), y: Math.round(position.y / scale) };
}

function ensureDragSubscription() {
  if (dragSubscribed) return;
  dragSubscribed = true;
  void getCurrentWebview().onDragDropEvent((event) => {
    const p = event.payload;
    switch (p.type) {
      case "enter": {
        const { x, y } = toLogical(p.position);
        window.dispatchEvent(new CustomEvent("app:handleDragEnter"));
        window.dispatchEvent(new CustomEvent("app:handleDragOver", { detail: [x, y] }));
        break;
      }
      case "over": {
        const { x, y } = toLogical(p.position);
        window.dispatchEvent(new CustomEvent("app:handleDragOver", { detail: [x, y] }));
        break;
      }
      case "leave":
        window.dispatchEvent(new CustomEvent("app:handleDragLeave"));
        break;
      case "drop": {
        const { x, y } = toLogical(p.position);
        window.dispatchEvent(new CustomEvent("app:filesDropped"));
        if (fileDropHandler) fileDropHandler(x, y, p.paths ?? []);
        break;
      }
    }
  });
}

export function OnFileDrop(callback) {
  fileDropHandler = callback;
  ensureDragSubscription();
}

export function OnFileDropOff() {
  fileDropHandler = null;
}

// Window dragging. The app marks draggable chrome with the inheriting CSS
// custom property `--app-draggable: drag` (class `.app-drag`) and excludes
// interactive bits with `--app-draggable: no-drag`. Tauri has no native
// equivalent, so translate: on primary-button mousedown, if the target's
// computed `--app-draggable` resolves to "drag", start an OS window drag
// (double-click toggles maximize). Keeps all component markup unchanged.
// Linux and Windows keep the OS title bar, which already does both.
function initWindowDrag() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (!isMac) return;
  const win = getCurrentWindow();
  const isDrag = (target) => {
    if (!(target instanceof Element)) return false;
    return getComputedStyle(target).getPropertyValue("--app-draggable").trim() === "drag";
  };
  document.addEventListener(
    "mousedown",
    (e) => {
      if (e.button !== 0 || !isDrag(e.target)) return;
      e.preventDefault();
      void win.startDragging().catch(() => {});
    },
    { capture: true },
  );
  document.addEventListener("dblclick", (e) => {
    if (e.button !== 0 || !isDrag(e.target)) return;
    void win.toggleMaximize().catch(() => {});
  });
}

initWindowDrag();
if (typeof window !== "undefined") {
  keepTauriCallbackIdsUnique();
  installWebviewGuards();
}

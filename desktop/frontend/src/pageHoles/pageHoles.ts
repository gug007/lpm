import { create } from "zustand";
import { CanCutPages, CutPages } from "../../bridge/commands";
import { toWindowPoints } from "../interfaceZoom";
import { isMac, isWindows } from "../platform";
import { useOverlayStore } from "../store/overlay";
import { openPopups, portaled, type PopupBox } from "./popupBoxes";

// A browser tab's page and a mini app's are native views over the whole
// interface, so a popup opens underneath them. While a page is on show, this
// tells the app where the open popups are, and the page gets a hole there: the
// popup shows through it and takes its own clicks, and the page keeps running.
// Nothing here runs on a timer: it waits for a popup to open, move or close.

interface Cut {
  holes: PopupBox[];
  through: boolean;
  dim: number;
}

// How long a popup may take to fade out once it's closed.
const CLOSING_MS = 400;

const WHOLE: Cut = { holes: [], through: false, dim: 0 };

/** `cuts`: popups open over a live page here, rather than hide it.
 *  `dimmed`: a dialog is darkening the app. */
export const usePageHoles = create<{ cuts: boolean; dimmed: boolean }>(() => ({ cuts: isMac, dimmed: false }));

if (isWindows) {
  void CanCutPages().then(
    (cuts) => cuts && usePageHoles.setState({ cuts }),
    () => {},
  );
}

const pages = new Set<HTMLElement>();
let frame = 0;
// Whether a popup was open when last looked, over a page or not.
let open = false;
let stop: (() => void) | null = null;
let watched = new WeakSet<Element>();
let resized: ResizeObserver | null = null;
let changed: MutationObserver | null = null;

/** Keeps holes in the page laid over `el` until the returned call. */
export function watchPage(el: HTMLElement): () => void {
  pages.add(el);
  stop ??= start();
  resized?.observe(el);
  schedule();
  return () => {
    pages.delete(el);
    if (pages.size > 0) return;
    stop?.();
    stop = null;
  };
}

function start(): () => void {
  watched = new WeakSet();
  resized = new ResizeObserver(schedule);
  changed = new MutationObserver(schedule);
  changed.observe(document.body, { childList: true });
  window.addEventListener("resize", follow);
  window.addEventListener("scroll", follow, true);
  window.addEventListener("pointerdown", onPress, true);
  const unsubscribe = useOverlayStore.subscribe(schedule);
  return () => {
    cancelAnimationFrame(frame);
    frame = 0;
    resized?.disconnect();
    changed?.disconnect();
    window.removeEventListener("resize", follow);
    window.removeEventListener("scroll", follow, true);
    window.removeEventListener("pointerdown", onPress, true);
    unsubscribe();
    show(WHOLE);
  };
}

// A terminal's output scrolls all the time, which matters only to a popup that
// could move with it.
function follow() {
  if (open) schedule();
}

// A popup that a click on the page doesn't close would keep the pointer from
// the page for good, so it's taken for one that stays open.
function onPress(e: PointerEvent) {
  if (![...pages].some((el) => el.contains(e.target as Node))) return;
  const popups = portaled();
  setTimeout(() => {
    for (const el of popups) if (el.isConnected) el.setAttribute("data-stays-open", "");
  }, CLOSING_MS);
}

function schedule() {
  frame ||= requestAnimationFrame(() => {
    frame = 0;
    sync();
  });
}

function sync() {
  const { blocking, inline } = useOverlayStore.getState();
  const roots = inline.map((ref) => ref.current);
  const { boxes, dim, passing, drawn } = openPopups(roots);
  for (const el of [...portaled(), ...roots]) if (el) watchTree(el);
  for (const el of drawn) watchSize(el);
  open = boxes.length > 0;
  const areas = open ? [...pages].map((el) => el.getBoundingClientRect()) : [];
  show({
    holes: boxes.filter((box) => areas.some((area) => overlaps(box, area))).map(toWindowPoints),
    // The app hears nothing of a pointer that's on the page, so it takes the
    // pointer itself while a popup waits for it to leave.
    through: blocking > 0 || passing,
    dim,
  });
  if (drawn.some(isMoving)) schedule();
}

// A dialog's own content doesn't move it, so only its box is watched: what's
// inside can be a terminal or an editor, changing all the time.
function watchTree(root: Element) {
  if (watched.has(root)) return;
  watched.add(root);
  const dialog = root.querySelector(":scope > [data-modal-box]");
  if (dialog) {
    changed?.observe(root, { childList: true, attributes: true });
    changed?.observe(dialog, { attributes: true });
  } else {
    changed?.observe(root, { childList: true, subtree: true, attributes: true });
  }
}

// Observing an element again reports its size again, which would never end.
const sized = new WeakMap<Element, ResizeObserver>();
function watchSize(el: Element) {
  if (!resized || sized.get(el) === resized) return;
  sized.set(el, resized);
  resized.observe(el);
}

function isMoving(el: Element): boolean {
  return (el.getAnimations?.() ?? []).some(
    (a) => a.playState === "running" && a.effect?.getComputedTiming().endTime !== Infinity,
  );
}

function overlaps(box: PopupBox, area: DOMRect): boolean {
  return (
    box.x < area.right && box.x + box.width > area.left && box.y < area.bottom && box.y + box.height > area.top
  );
}

let sent = JSON.stringify(WHOLE);
let next: Cut | null = null;
let sending = false;

function show(cut: Cut) {
  const dimmed = cut.dim > 0;
  if (usePageHoles.getState().dimmed !== dimmed) usePageHoles.setState({ dimmed });
  next = cut;
  if (!sending) void send();
}

// One at a time, so a popup's last place is never overtaken by an earlier one.
async function send() {
  sending = true;
  while (next) {
    const cut: Cut = next;
    next = null;
    const key = JSON.stringify(cut);
    if (key === sent) continue;
    sent = key;
    await CutPages(cut).catch(() => {
      sent = "";
    });
  }
  sending = false;
}

// Where the app's popups are drawn, read from the DOM: the pages laid over the
// app get a hole there (see pageHoles.ts).

export interface PopupBox {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

export interface OpenPopups {
  boxes: PopupBox[];
  // How much the open dialogs' backdrops darken the app, from 0 to 1.
  dim: number;
  // Whether one is open that goes away once the pointer or a click is
  // elsewhere: a tooltip, a hover card, a menu.
  passing: boolean;
  // The elements the boxes were read from or may yet be, to watch for changes.
  drawn: Element[];
}

// Smaller than this is a measuring or screen-reader element, not a popup.
const MIN_SIZE = 4;
const NOT_DRAWN = new Set(["SCRIPT", "STYLE", "LINK", "TEMPLATE", "NOSCRIPT"]);
const REPLACED = new Set(["IMG", "VIDEO", "CANVAS", "IFRAME", "INPUT", "TEXTAREA", "svg"]);

export function openPopups(inline: readonly (Element | null)[]): OpenPopups {
  const found: OpenPopups = { boxes: [], dim: 0, passing: false, drawn: [] };
  for (const root of portaled()) {
    const dialog = root.querySelector(":scope > [data-modal-box]");
    if (dialog) {
      addDialog(root, dialog, found);
      continue;
    }
    const before = found.boxes.length;
    addDrawn(root, found);
    if (!root.hasAttribute("data-stays-open")) found.passing ||= found.boxes.slice(before).some(isInWindow);
  }
  for (const root of inline) if (root) addFloating(root, found);
  found.boxes = found.boxes.filter(
    (box, i) => !found.boxes.some((other, j) => contains(other, box) && (j < i || !contains(box, other))),
  );
  return found;
}

/** What's portaled out of the app's own tree, as most popups are. */
export function portaled(): Element[] {
  return [...document.body.children].filter((el) => el.id !== "root" && !NOT_DRAWN.has(el.tagName));
}

// A dialog is one box, however much it holds.
function addDialog(root: Element, dialog: Element, found: OpenPopups) {
  const backdrop = root.querySelector(":scope > [data-modal-backdrop]");
  if (backdrop) {
    found.drawn.push(backdrop);
    const darkened = alphaOf(getComputedStyle(backdrop).backgroundColor);
    found.dim = 1 - (1 - found.dim) * (1 - darkened);
  }
  let surface = dialog;
  while (!paints(surface, getComputedStyle(surface)) && surface.childElementCount === 1) {
    surface = surface.children[0];
  }
  const style = getComputedStyle(surface);
  found.drawn.push(dialog, surface);
  if (isHidden(style) || style.visibility === "hidden") return;
  const box = boxOf(surface.getBoundingClientRect(), style);
  if (isBig(box)) found.boxes.push(box);
}

// What floats inside `el`, when `el` itself sits in the app's layout.
function addFloating(el: Element, found: OpenPopups) {
  const style = getComputedStyle(el);
  if (isHidden(style)) {
    // It may be on its way in.
    found.drawn.push(el);
    return;
  }
  if (style.position === "absolute" || style.position === "fixed") addDrawn(el, found);
  else for (const child of el.children) addFloating(child, found);
}

// The outermost surfaces drawn in `el`, with anything that reaches past them,
// as a submenu does. `within` is the surface `el` is on.
function addDrawn(el: Element, found: OpenPopups, within?: PopupBox) {
  const style = getComputedStyle(el);
  if (isHidden(style)) {
    // It may be on its way in.
    found.drawn.push(el);
    return;
  }
  const box = boxOf(el.getBoundingClientRect(), style);
  const drawn = isBig(box) && style.visibility !== "hidden" && paints(el, style);
  let surface = within;
  if (drawn && !(within && contains(within, box))) {
    found.boxes.push(box);
    found.drawn.push(el);
    surface = box;
  } else if (!within) {
    found.drawn.push(el);
  }
  if (REPLACED.has(el.tagName) || (surface && style.overflow !== "visible" && style.overflow !== "")) return;
  for (const child of el.children) {
    // A tooltip's arrow: a square hole would show around it.
    if (surface && child.getAttribute("aria-hidden") === "true") continue;
    addDrawn(child, found, surface);
  }
}

function isInWindow(box: PopupBox): boolean {
  return box.x + box.width > 0 && box.y + box.height > 0 && box.x < window.innerWidth && box.y < window.innerHeight;
}

function isBig(box: PopupBox): boolean {
  return box.width >= MIN_SIZE && box.height >= MIN_SIZE;
}

function isHidden(style: CSSStyleDeclaration): boolean {
  return style.display === "none" || style.opacity === "0";
}

function paints(el: Element, style: CSSStyleDeclaration): boolean {
  if (REPLACED.has(el.tagName)) return true;
  if (style.backgroundImage && style.backgroundImage !== "none") return true;
  if (alphaOf(style.backgroundColor) > 0) return true;
  return [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && !!node.textContent?.trim());
}

/** The opacity of a computed color, however the engine writes it:
 *  `rgba(0, 0, 0, 0.4)`, `oklab(0 0 0 / 0.4)`, `rgb(1, 2, 3)`. */
export function alphaOf(color: string): number {
  if (!color || color === "transparent") return 0;
  const alpha = /\/\s*([\d.]+)(%?)\s*\)$/.exec(color) ?? /^rgba\((?:[^,]+,){3}\s*([\d.]+)(%?)\s*\)$/.exec(color);
  if (!alpha) return 1;
  return Number(alpha[1]) / (alpha[2] ? 100 : 1);
}

function boxOf(rect: DOMRect, style: CSSStyleDeclaration): PopupBox {
  const corner = parseFloat(style.borderTopLeftRadius) || 0;
  const percent = style.borderTopLeftRadius?.includes("%");
  return {
    x: rect.left,
    y: rect.top,
    width: rect.width,
    height: rect.height,
    radius: percent ? (Math.min(rect.width, rect.height) * corner) / 100 : corner,
  };
}

function contains(outer: PopupBox, inner: PopupBox): boolean {
  return (
    inner.x >= outer.x - 1 &&
    inner.y >= outer.y - 1 &&
    inner.x + inner.width <= outer.x + outer.width + 1 &&
    inner.y + inner.height <= outer.y + outer.height + 1
  );
}

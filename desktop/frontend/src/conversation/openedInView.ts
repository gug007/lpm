import { ABOVE_ROW, PIN_HEIGHT } from "./pinnedPrompt";

// Clear of the button back to the end, over the foot of the chat.
const FOOT = 48;

/** How far the chat scrolls to show `opened`, which a click just opened under
 *  itself: to the end for a reader who was there, and never past its own top,
 *  under the prompt line. 0 when it already shows whole. */
export function toOpened(scroller: HTMLElement, opened: Element, zoom: number, atEnd: boolean): number {
  const box = scroller.getBoundingClientRect();
  const at = opened.getBoundingClientRect();
  const hidden = at.bottom - (box.bottom - FOOT);
  if (hidden <= 0) return 0;
  const end = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
  const room = at.top - box.top - ABOVE_ROW - PIN_HEIGHT * zoom;
  return Math.max(0, Math.min(atEnd ? end : hidden, end, room));
}

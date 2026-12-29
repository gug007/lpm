import type { KeyboardEvent } from "react";

/** The keys that ask for what a right-click opens. Windows and Linux send a
 *  right-click of their own for them, which `preventDefault` holds back. */
export function opensMenu(e: Pick<KeyboardEvent, "key" | "shiftKey">): boolean {
  return e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey);
}

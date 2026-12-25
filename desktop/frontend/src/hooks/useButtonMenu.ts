import { useRef, useState } from "react";
import { useDismissOnEscape } from "./useDismissOnEscape";
import { useOutsideClick } from "./useOutsideClick";

/** A button that opens a menu under it. A click outside closes the menu, and so
 *  does Escape, which leaves the focus on the button. */
export function useButtonMenu() {
  const [open, setOpen] = useState(false);
  const menuRef = useOutsideClick<HTMLDivElement>(() => setOpen(false), open);
  const buttonRef = useRef<HTMLButtonElement>(null);
  useDismissOnEscape(open, () => {
    setOpen(false);
    buttonRef.current?.focus();
  });
  return { open, setOpen, menuRef, buttonRef };
}

import { useEventListener } from "./useEventListener";

// Escape closes an open menu or popover, captured so it closes before whatever
// it sits in (a modal, the + popup) hears the key. `covered`: the key belongs to
// something opened over it since.
export function useDismissOnEscape(open: boolean, onDismiss: () => void, covered?: () => boolean) {
  useEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || covered?.()) return;
      e.preventDefault();
      e.stopPropagation();
      onDismiss();
    },
    document,
    open,
    true,
  );
}

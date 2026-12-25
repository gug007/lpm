import {
  useCallback,
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import { useEventListener } from "../../hooks/useEventListener";
import { isImeComposing } from "../../imeComposing";
import { useHeldTop } from "../../hooks/useHeldTop";
import { useModalDrag } from "../../hooks/useModalDrag";
import { useOverlay } from "../../store/overlay";
import { coveredByLayer } from "./layers";
import { clearCaretOutside, editorCaret, restoreCaret } from "./modalCaret";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  backdropClassName?: string;
  containerClassName?: string;
  contentClassName?: string;
  zIndexClassName?: string;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  // When false the modal floats without dimming or capturing pointer events on
  // the page behind it, so the rest of the app stays interactive.
  backdrop?: boolean;
  // When true the content can be dragged to reposition it by pressing anywhere
  // inside an element marked [data-modal-drag-handle] (e.g. its header).
  draggable?: boolean;
  // When true the top edge stays where it is once the user works in the dialog,
  // which then grows downward only. Its max height should stop at
  // `var(--modal-room)`, the space left under that edge (useHeldTop).
  holdTop?: boolean;
  // When false the dialog leaves focus where it is — for read-only HUDs with
  // nothing focusable inside, which would otherwise blur whatever is behind.
  autoFocus?: boolean;
  // When true the dialog steps aside without unmounting (a minimized file
  // viewer keeps its video playing) and the app behind it stays fully live:
  // no backdrop, focus and shortcuts go back to the app, the in-pane browser
  // stays up, and containerClassName places the content instead of centering.
  passive?: boolean;
  ref?: Ref<HTMLDivElement>;
}

export function Modal({
  open,
  onClose,
  children,
  backdropClassName = "bg-black/40",
  containerClassName = "",
  contentClassName = "",
  zIndexClassName = "z-50",
  closeOnBackdrop = true,
  closeOnEscape = true,
  backdrop = true,
  draggable = false,
  holdTop = false,
  autoFocus = true,
  passive = false,
  ref,
}: ModalProps) {
  const dimmed = backdrop && !passive;

  // A blocking modal owns Escape globally; a non-blocking one must not hijack
  // it from the rest of the app, so it handles Escape only when focused (below).
  // An Esc that closes a word's choices while it's being typed isn't for it.
  // The key is marked spent, so a page that also leaves on Escape stays put.
  useEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || isImeComposing(e) || coveredByLayer(contentRef.current)) return;
      e.preventDefault();
      onClose();
    },
    document,
    open && closeOnEscape && dimmed,
  );

  useOverlay(open && !passive, { floating: !dimmed });

  const contentRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<Element | null>(null);
  const caretRef = useRef<Range | null>(null);
  const wasOpenRef = useRef(false);

  // Captured during render, not in the effect below: an autoFocus child takes
  // focus during the commit, so by effect time the opener is already lost.
  if (open && !wasOpenRef.current) {
    previousFocusRef.current = document.activeElement;
    caretRef.current = editorCaret();
  }
  wasOpenRef.current = open;

  // While stepped aside, wherever the user works becomes the spot to return to.
  useEventListener(
    "focusin",
    (e) => {
      if (contentRef.current?.contains(e.target as Node)) return;
      previousFocusRef.current = e.target as Element;
      caretRef.current = null;
    },
    document,
    open && passive,
  );

  // Move focus into the dialog on open (unless the caller opted out, or already
  // focused something inside, e.g. an autoFocus input) so Enter/Tab don't act on
  // the obscured trigger; on close or stepping aside, hand focus back to the
  // opener — but only when focus is still in the dialog or dropped to body,
  // never yanking it from a spot the user deliberately moved to.
  useEffect(() => {
    if (!open) return;
    const content = contentRef.current;
    const handBack = () => {
      const prev = previousFocusRef.current;
      const active = document.activeElement;
      if (
        prev instanceof HTMLElement &&
        prev.isConnected &&
        (active === document.body || (content?.contains(active) ?? false))
      ) {
        prev.focus();
        restoreCaret(caretRef.current, prev);
      }
    };
    if (passive) handBack();
    else if (autoFocus && content && !content.contains(document.activeElement)) content.focus();
    if (!passive && content?.contains(document.activeElement)) clearCaretOutside(content);
    return () => {
      // Still connected means a dev StrictMode effect re-run or a step aside,
      // not a close.
      if (content?.isConnected) return;
      handBack();
    };
  }, [open, passive, autoFocus]);

  // Gate on `open` too: the content element is created/destroyed with it, so the
  // drag hook re-measures and re-observes the fresh node each time it reopens.
  const drag = useModalDrag(contentRef, draggable && open);
  const held = useHeldTop(contentRef, holdTop && open && !passive, drag);

  // Re-center each time the modal opens, so a position from a previous open
  // doesn't linger.
  useEffect(() => {
    if (open) drag.reset();
  }, [open, drag.reset]);

  const setContentRef = useCallback(
    (node: HTMLDivElement | null) => {
      contentRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) (ref as { current: HTMLDivElement | null }).current = node;
    },
    [ref],
  );

  if (!open) return null;

  // Only style while actually moved/dragging: an idle draggable modal then
  // behaves exactly like a non-draggable one (no transform → no GPU layer, no
  // per-render style churn).
  const moved = drag.offset.x !== 0 || drag.offset.y !== 0;
  const dragStyle: CSSProperties | undefined =
    draggable && (moved || drag.dragging)
      ? {
          transform: moved
            ? `translate3d(${drag.offset.x}px, ${drag.offset.y}px, 0)`
            : undefined,
          touchAction: drag.dragging ? "none" : undefined,
        }
      : undefined;

  return createPortal(
    <div
      data-modal-overlay={!passive || undefined}
      className={`fixed inset-0 ${zIndexClassName} flex ${passive ? "" : "items-center justify-center"} ${
        dimmed ? "" : "pointer-events-none"
      } ${containerClassName}`}
    >
      {dimmed && (
        <div
          data-modal-backdrop
          className={`absolute inset-0 ${backdropClassName}`}
          onClick={closeOnBackdrop ? onClose : undefined}
        />
      )}
      <div
        ref={setContentRef}
        data-modal-box
        role="dialog"
        aria-modal={dimmed}
        tabIndex={-1}
        onKeyDown={
          !dimmed && closeOnEscape
            ? (e) => {
                if (e.key !== "Escape" || isImeComposing(e) || coveredByLayer(contentRef.current)) return;
                // Marked handled so a window listener behind it, like the
                // board's, doesn't take the same Esc once the modal is gone.
                e.preventDefault();
                onClose();
              }
            : undefined
        }
        onPointerDown={draggable ? drag.onPointerDown : undefined}
        onPointerDownCapture={holdTop ? held.hold : undefined}
        onKeyDownCapture={holdTop ? held.hold : undefined}
        style={held.style ? { ...held.style, ...dragStyle } : dragStyle}
        className={`relative outline-none ${dimmed ? "" : "pointer-events-auto"} ${contentClassName}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

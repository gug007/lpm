import {
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { SmileIcon } from "./icons";
import { EMOJI_PANEL_HEIGHT_PX, EmojiPickerPanel } from "./EmojiPickerPanel";
import { EmojiMark } from "./EmojiMark";
import { useEventListener } from "../hooks/useEventListener";
import { useDismissOnEscape } from "../hooks/useDismissOnEscape";
import { usePanelStyle } from "../hooks/usePanelStyle";
import { placePanel } from "../panelPlacement";
import { insertAtSelection } from "../insertAtSelection";

const PANEL_MIN_WIDTH_PX = 300;
const PANEL_MAX_WIDTH_PX = 360;
const PANEL_Z_INDEX = "z-[70]";

const TOGGLE_BASE_CLASS =
  "absolute top-1/2 grid -translate-y-1/2 place-items-center rounded-md transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";
const TOGGLE_OPEN_CLASS = "bg-[var(--bg-hover)] text-[var(--text-primary)]";
const TOGGLE_CLOSED_CLASS = "text-[var(--text-muted)]";

const PANEL_CLASS = `${PANEL_Z_INDEX} flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] shadow-2xl`;

type Size = "sm" | "md";

const SIZES: Record<Size, { button: string; icon: number }> = {
  sm: { button: "right-1.5 h-7 w-7", icon: 16 },
  md: { button: "right-2 h-8 w-8", icon: 18 },
};

interface EmojiPickerButtonProps {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (next: string) => void;
  size?: Size;
}

export function EmojiPickerButton({
  inputRef,
  value,
  onChange,
  size = "sm",
}: EmojiPickerButtonProps) {
  // Keep the picker open while clicking back into the input so several emoji
  // can be inserted in a row.
  const { open, setOpen, toggleRef, panelRef, panelStyle } = useEmojiPanel(
    inputRef,
    "right",
    [inputRef],
  );
  const { button: sizeButtonClass, icon: iconSize } = SIZES[size];

  const handleSelect = (emoji: string) => {
    const { value: next, cursor } = insertAtSelection(
      inputRef.current,
      value,
      emoji,
    );
    onChange(next);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(cursor, cursor);
    });
  };

  const toggleClass = [
    TOGGLE_BASE_CLASS,
    sizeButtonClass,
    open ? TOGGLE_OPEN_CLASS : TOGGLE_CLOSED_CLASS,
  ].join(" ");

  return (
    <>
      <button
        ref={toggleRef}
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
        aria-label="Insert emoji"
        aria-pressed={open}
        className={toggleClass}
      >
        <SmileIcon size={iconSize} />
      </button>
      <EmojiPanelPortal
        open={open}
        panelStyle={panelStyle}
        panelRef={panelRef}
        onSelect={handleSelect}
      />
    </>
  );
}

interface EmojiSlotButtonProps {
  // The panel matches this input's width and gives the focus back to it.
  inputRef: RefObject<HTMLInputElement | null>;
  // The currently selected emoji, or "" when none is set yet.
  value: string;
  onSelect: (emoji: string) => void;
  size?: Size;
  // Shown when no emoji is set yet. Defaults to a smiley.
  placeholder?: ReactNode;
  // Fill the relative parent (a standalone slot) instead of the default
  // left-anchored overlay used inside a composer input.
  fill?: boolean;
  // Offer the agents' marks too, for an action's or a tab's emoji.
  agents?: boolean;
}

/**
 * A leading emoji slot: shows the chosen emoji (or a placeholder) and opens the
 * picker to set a single dedicated emoji — unlike EmojiPickerButton, it replaces
 * the value rather than inserting into the input's text.
 */
export function EmojiSlotButton({
  inputRef,
  value,
  onSelect,
  size = "md",
  placeholder,
  fill = false,
  agents = false,
}: EmojiSlotButtonProps) {
  const { open, setOpen, toggleRef, panelRef, panelStyle } = useEmojiPanel(inputRef, "left");
  const { icon: iconSize } = SIZES[size];

  const handleSelect = (emoji: string) => {
    onSelect(emoji);
    setOpen(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <>
      <button
        ref={toggleRef}
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
        aria-label={value ? "Change emoji" : "Pick emoji"}
        aria-pressed={open}
        className={`grid place-items-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] ${
          fill ? "absolute inset-0" : "absolute left-2 top-1/2 h-8 w-8 -translate-y-1/2"
        } ${
          open
            ? "bg-[var(--bg-hover)] text-[var(--text-primary)]"
            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        }`}
      >
        {value ? (
          <span className="text-[18px] leading-none">
            <EmojiMark emoji={value} size={18} />
          </span>
        ) : (
          <span className="flex items-center justify-center [&>svg]:h-[18px] [&>svg]:w-[18px]">
            {placeholder ?? <SmileIcon size={iconSize} />}
          </span>
        )}
      </button>
      <EmojiPanelPortal
        open={open}
        panelStyle={panelStyle}
        panelRef={panelRef}
        onSelect={handleSelect}
        agents={agents}
      />
    </>
  );
}

// Shared open/anchor/dismiss machinery for the two emoji triggers above. The
// panel lines up with its button, on the button's own side of the field.
function useEmojiPanel(
  inputRef: RefObject<HTMLInputElement | null>,
  align: "left" | "right",
  extraDismissRefs: ReadonlyArray<RefObject<HTMLElement | null>> = [],
) {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelStyle = usePanelStyle(open, () => {
    const field = inputRef.current?.getBoundingClientRect();
    const button = toggleRef.current?.getBoundingClientRect();
    if (!field || !button) return null;
    return placePanel(
      { top: field.top, bottom: field.bottom, left: button.left, right: field.right },
      {
        height: EMOJI_PANEL_HEIGHT_PX,
        width: clamp(field.width, PANEL_MIN_WIDTH_PX, PANEL_MAX_WIDTH_PX),
        align,
      },
    );
  });

  useDismissOnOutsideClick(open, () => setOpen(false), [
    panelRef,
    toggleRef,
    ...extraDismissRefs,
  ]);
  useDismissOnEscape(open, () => {
    setOpen(false);
    inputRef.current?.focus();
  });

  return { open, setOpen, toggleRef, panelRef, panelStyle };
}

function EmojiPanelPortal({
  open,
  panelStyle,
  panelRef,
  onSelect,
  agents = false,
}: {
  open: boolean;
  panelStyle: CSSProperties | null;
  panelRef: RefObject<HTMLDivElement | null>;
  onSelect: (emoji: string) => void;
  agents?: boolean;
}) {
  if (!open || !panelStyle) return null;
  return createPortal(
    <div ref={panelRef} style={panelStyle} className={PANEL_CLASS}>
      <EmojiPickerPanel onSelect={onSelect} agents={agents} />
    </div>,
    document.body,
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function useDismissOnOutsideClick(
  open: boolean,
  onDismiss: () => void,
  refs: ReadonlyArray<RefObject<HTMLElement | null>>,
) {
  useEventListener(
    "mousedown",
    (e) => {
      const target = e.target as Node;
      if (refs.some((ref) => ref.current?.contains(target))) return;
      onDismiss();
    },
    document,
    open,
  );
}

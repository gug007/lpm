import { useLayoutEffect, useRef, type RefObject } from "react";
import { isImeComposing } from "../../imeComposing";

interface AddressFieldProps {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  /** The address of what's on show, which Esc puts back. */
  own: string;
  onType: (text: string) => void;
  onRestore: () => void;
  /** The field was left, with whatever it says. */
  onLeave: () => void;
  onGo: () => void;
}

/** A Browser tab's address. As in any browser, the click or key that gets to it
 *  selects all of it, a second click places the cursor, and Esc puts the page's
 *  own address back. */
export function AddressField({ inputRef, value, own, onType, onRestore, onLeave, onGo }: AddressFieldProps) {
  const entering = useRef(false);
  // The window lost the keyboard, not the field: it comes back as it was.
  const away = useRef(false);
  const restored = useRef(false);

  useLayoutEffect(() => {
    if (!restored.current) return;
    restored.current = false;
    inputRef.current?.select();
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onGo();
      }}
    >
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => onType(e.target.value)}
        onMouseDown={(e) => {
          entering.current = e.button === 0 && document.activeElement !== e.currentTarget;
        }}
        onFocus={(e) => {
          if (!away.current && !entering.current) e.currentTarget.select();
          away.current = false;
        }}
        onMouseUp={(e) => {
          const field = e.currentTarget;
          // Text dragged over on the way in is the selection that was meant.
          if (entering.current && field.selectionStart === field.selectionEnd) {
            // WebKit places the cursor on release, over the selection.
            e.preventDefault();
            field.select();
          }
          entering.current = false;
        }}
        onBlur={(e) => {
          entering.current = false;
          away.current = document.activeElement === e.currentTarget;
          if (!away.current) onLeave();
        }}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || isImeComposing(e) || value === own) return;
          e.preventDefault();
          e.stopPropagation();
          restored.current = true;
          onRestore();
        }}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        aria-label="Address"
        placeholder="Search Google or enter a URL…"
        className="h-7 w-full rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2.5 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--text-muted)]/60"
      />
    </form>
  );
}

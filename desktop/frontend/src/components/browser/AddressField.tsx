import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import type { BrowserService } from "../../browserServices";
import { isImeComposing } from "../../imeComposing";
import { AddressSuggestionList } from "./AddressSuggestionList";
import { suggestionRowId, useAddressSuggestions } from "./useAddressSuggestions";

interface AddressFieldProps {
  projectName: string;
  /** The project's services that are serving pages. */
  services: readonly BrowserService[];
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  /** The address of what's on show, which Esc puts back. */
  own: string;
  onType: (text: string) => void;
  onRestore: () => void;
  /** The field was left, with whatever it says. */
  onLeave: () => void;
  onGo: () => void;
  /** One of the suggestions was chosen. */
  onOpen: (target: string) => void;
  /** At the start of the field, while a page is on show. */
  site?: ReactNode;
}

/** A Browser tab's address. As in any browser, the click or key that gets to it
 *  selects all of it, a second click places the cursor, and Esc puts the page's
 *  own address back. */
export function AddressField({
  projectName,
  services,
  inputRef,
  value,
  own,
  onType,
  onRestore,
  onLeave,
  onGo,
  onOpen,
  site,
}: AddressFieldProps) {
  const suggestions = useAddressSuggestions(projectName, services, onOpen);
  const { list } = suggestions;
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
      className="relative"
      onSubmit={(e) => {
        e.preventDefault();
        suggestions.close();
        onGo();
      }}
    >
      {site}
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => {
          onType(e.target.value);
          suggestions.type(e.target.value);
        }}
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
          if (away.current) return;
          suggestions.close();
          onLeave();
        }}
        onKeyDown={(e) => {
          if (suggestions.onKey(e)) return;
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
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={list !== null}
        aria-controls={list?.id}
        aria-activedescendant={list && list.chosen >= 0 ? suggestionRowId(list.id, list.chosen) : undefined}
        placeholder="Search Google or enter a URL…"
        className={`h-7 w-full rounded-md border border-[var(--border)] bg-[var(--bg-primary)] pr-2.5 ${site ? "pl-8" : "pl-2.5"} text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--text-muted)]/60`}
      />
      {list && <AddressSuggestionList list={list} fieldRef={inputRef} />}
    </form>
  );
}

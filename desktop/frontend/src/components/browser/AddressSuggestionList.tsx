import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useOverlay } from "../../store/overlay";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { AddressSuggestionRow } from "./AddressSuggestionRow";
import { suggestionRowId, type SuggestionList } from "./useAddressSuggestions";

const GAP = 5;
const EDGE = 8;

interface AddressSuggestionListProps {
  list: SuggestionList;
  fieldRef: RefObject<HTMLElement | null>;
}

/** What the address field offers, under it and as wide. */
export function AddressSuggestionList({ list, fieldRef }: AddressSuggestionListProps) {
  const [box, setBox] = useState<{ left: number; top: number; width: number } | null>(null);
  const close = useRef(list.close);
  close.current = list.close;
  useOverlay();

  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    const place = () => {
      const r = field.getBoundingClientRect();
      setBox({ left: r.left, top: r.bottom + GAP, width: r.width });
    };
    place();
    const observer = new ResizeObserver(() => {
      // The tab went behind another.
      if (field.offsetParent === null) close.current();
      else place();
    });
    observer.observe(field);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [fieldRef]);

  if (!box) return null;
  return createPortal(
    <div
      id={list.id}
      role="listbox"
      aria-label="Suggestions"
      onMouseDown={(e) => e.preventDefault()}
      className="fixed z-[80] overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] py-1 shadow-lg"
      style={{ ...box, maxHeight: `calc(100vh - ${box.top + EDGE}px)` }}
    >
      {list.items.map((item, i) => (
        <div key={`${item.kind} ${item.target}`}>
          {item.kind === "search" && i > 0 && <ContextMenuSeparator />}
          <AddressSuggestionRow
            id={suggestionRowId(list.id, i)}
            item={item}
            chosen={i === list.chosen}
            onPoint={() => list.point(i)}
            onOpen={() => list.open(item)}
            onForget={() => list.forget(item)}
          />
        </div>
      ))}
    </div>,
    document.body,
  );
}

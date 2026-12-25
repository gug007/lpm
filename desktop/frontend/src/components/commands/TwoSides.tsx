import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { isImeComposing } from "../../imeComposing";
import { TEXT_ACTION } from "../ui/buttons";
import { coveredByLayer } from "../ui/layers";
import { useNarrowTab } from "./narrowTab";

interface TwoSidesProps {
  // `hidden` while a narrow tab shows what's open instead.
  list: (hidden: boolean) => ReactNode;
  // What the right side has open, or null for nothing.
  open: string | null;
  // Finds the row in the list that opens `key`.
  rowOf: (key: string) => string;
  backLabel: string;
  // Esc goes back too, but never from an edit that isn't saved.
  dirty: boolean;
  onBack: () => void;
  children: ReactNode;
}

// The list and what's open in it, side by side. In a narrow tab one at a time:
// the list, or what's open at full width under a way back, the keyboard going
// along with it.
export function TwoSides({ list, open, rowOf, backLabel, dirty, onBack, children }: TwoSidesProps) {
  const narrow = useNarrowTab();
  const listHidden = narrow && open !== null;
  const listRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const lastOpen = useRef(open);
  const wasHidden = useRef(false);

  useLayoutEffect(() => {
    if (open !== null) lastOpen.current = open;
  }, [open]);

  useLayoutEffect(() => {
    if (listHidden === wasHidden.current) return;
    wasHidden.current = listHidden;
    const side = listRef.current;
    const active = document.activeElement;
    // Only focus that went away with a side is moved, never focus elsewhere.
    const lost = !active || active === document.body || (listHidden && !!side?.contains(active));
    if (!lost) return;
    if (listHidden) {
      backRef.current?.focus({ preventScroll: true });
      return;
    }
    const row = lastOpen.current ? side?.querySelector<HTMLElement>(rowOf(lastOpen.current)) : null;
    (row ?? side?.querySelector<HTMLElement>("input"))?.focus();
  }, [listHidden, rowOf]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Escape" || !listHidden || dirty || e.defaultPrevented || isImeComposing(e)) return;
    if (!e.currentTarget.contains(e.target as Node) || coveredByLayer(e.currentTarget)) return;
    e.preventDefault();
    e.stopPropagation();
    onBack();
  };

  return (
    <div className={`grid min-h-0 flex-1 ${narrow ? "grid-cols-1" : "grid-cols-[300px_minmax(0,1fr)]"}`}>
      <div ref={listRef} className={listHidden ? "hidden" : narrow ? "contents [&>*]:border-r-0" : "contents"}>
        {list(listHidden)}
      </div>
      {(!narrow || open !== null) && (
        <div onKeyDown={onKeyDown} className="flex min-h-0 min-w-0 flex-col">
          {listHidden && (
            <div className="flex shrink-0 px-4 pb-1 pt-2">
              <button ref={backRef} type="button" onClick={onBack} className={`${TEXT_ACTION} -ml-1.5 h-7 gap-0.5`}>
                <ChevronLeft size={14} strokeWidth={2.2} />
                {backLabel}
              </button>
            </div>
          )}
          {children}
        </div>
      )}
    </div>
  );
}

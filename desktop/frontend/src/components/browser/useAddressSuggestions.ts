import { useId, useMemo, useState, type KeyboardEvent } from "react";
import type { BrowserService } from "../../browserServices";
import { isImeComposing } from "../../imeComposing";
import { forgetVisit, visitedPages } from "../../visitedPages";
import { addressSuggestions, isTypedAddress, type AddressSuggestion } from "./addressSuggestions";

export interface SuggestionList {
  id: string;
  items: AddressSuggestion[];
  /** The one ↵ opens, or -1 when it opens what was typed. */
  chosen: number;
  point: (index: number) => void;
  open: (item: AddressSuggestion) => void;
  forget: (item: AddressSuggestion) => void;
  close: () => void;
}

export const suggestionRowId = (listId: string, index: number) => `${listId}-${index}`;

/** The list under the address field while something is typed in it. */
export function useAddressSuggestions(
  projectName: string,
  services: readonly BrowserService[],
  onOpen: (target: string) => void,
) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const [pointed, setPointed] = useState<number | null>(null);
  const [forgotten, setForgotten] = useState(0);
  const items = useMemo(
    () => (typed === null ? [] : addressSuggestions(typed, services, visitedPages(projectName))),
    [typed, services, projectName, forgotten],
  );

  const type = (text: string) => {
    setTyped(text);
    setPointed(null);
  };
  const close = () => setTyped(null);
  const chosen = Math.min(pointed ?? (typed !== null && isTypedAddress(typed) ? -1 : 0), items.length - 1);

  const list: SuggestionList | null =
    items.length === 0
      ? null
      : {
          id,
          items,
          chosen,
          point: setPointed,
          open: (item) => {
            close();
            onOpen(item.target);
          },
          forget: (item) => {
            forgetVisit(projectName, item.target);
            setForgotten((n) => n + 1);
          },
          close,
        };

  /** Whether the list took the key. */
  const onKey = (e: KeyboardEvent): boolean => {
    if (!list || isImeComposing(e)) return false;
    const item = items[chosen];
    if (e.key === "ArrowDown") setPointed(chosen + 1 >= items.length ? 0 : chosen + 1);
    else if (e.key === "ArrowUp") setPointed(chosen <= 0 ? items.length - 1 : chosen - 1);
    else if (e.key === "Escape") close();
    else if (e.key === "Enter" && item) list.open(item);
    else if (e.key === "Delete" && e.shiftKey && item?.kind === "page") list.forget(item);
    else return false;
    e.preventDefault();
    e.stopPropagation();
    return true;
  };

  return { list, type, close, onKey };
}

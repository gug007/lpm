import { useCallback, useMemo, useRef, useState } from "react";
import { isImeComposing } from "../../imeComposing";
import { rewindChoices, type RewindChoice } from "../../conversation/rewindChoices";
import type { ConversationItem, PromptItem } from "../../conversation/types";
import { SearchIcon } from "../icons";
import { Modal } from "../ui/Modal";
import { ConversationRewindChoice, rewindChoiceId } from "./ConversationRewindChoice";

interface ConversationRewindPickerProps {
  items: ConversationItem[];
  /** Earlier entries aren't loaded yet. */
  more: boolean;
  loadingEarlier: boolean;
  onEarlier: () => void;
  onPick: (item: PromptItem) => void;
  onClose: () => void;
}

const LIST_ID = "rewind-choices";
const STEP: Record<string, number | undefined> = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 };

// /rewind typed in the chat: Claude's list of prompts to go back to, newest
// first, here rather than in the terminal under the chat.
export function ConversationRewindPicker({
  items,
  more,
  loadingEarlier,
  onEarlier,
  onPick,
  onClose,
}: ConversationRewindPickerProps) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const choices = useMemo(() => rewindChoices(items), [items]);
  const lowered = useMemo(() => choices.map((choice) => choice.item.text.toLowerCase()), [choices]);
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase();
    return words ? choices.filter((_, i) => lowered[i].includes(words)) : choices;
  }, [choices, lowered, query]);
  // Arrowing scrolls rows under a resting pointer, whose hover mustn't take the
  // selection back.
  const pointerMoved = useRef(true);
  const hover = useCallback((index: number) => {
    if (pointerMoved.current) setActive(index);
  }, []);
  const pick = useCallback((choice: RewindChoice) => onPick(choice.item), [onPick]);
  const current = Math.min(active, shown.length - 1);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (isImeComposing(event)) return;
    const step = STEP[event.key];
    if (step !== undefined && shown.length > 0) {
      event.preventDefault();
      pointerMoved.current = false;
      const next = Math.max(0, Math.min(shown.length - 1, current + step));
      setActive(next);
      document.getElementById(rewindChoiceId(next))?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (event.key === "Enter" && shown[current]) {
      event.preventDefault();
      pick(shown[current]);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      zIndexClassName="z-[60]"
      contentClassName="flex max-h-[min(70vh,36rem)] w-[34rem] max-w-[92vw] flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-xl"
    >
      <div onKeyDown={onKeyDown} className="flex min-h-0 flex-1 flex-col">
        <div className="px-5 pt-5">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">Rewind</h3>
          <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
            Go back to before a prompt. Claude forgets what came after it.
          </p>
        </div>
        <div className="px-5 pb-3 pt-3.5">
          <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-2.5 py-1.5 focus-within:border-[var(--accent-blue)]">
            <span className="text-[var(--text-muted)] [&>svg]:h-3.5 [&>svg]:w-3.5">
              <SearchIcon />
            </span>
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              placeholder="Search prompts"
              aria-label="Search prompts"
              role="combobox"
              aria-expanded
              aria-controls={LIST_ID}
              aria-activedescendant={shown.length > 0 ? rewindChoiceId(current) : undefined}
              data-text-scope=""
              spellCheck={false}
              autoFocus
              className="w-full bg-transparent text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
            />
          </div>
        </div>
        <div
          id={LIST_ID}
          role="listbox"
          aria-label="Prompts to rewind to"
          onMouseDown={(event) => event.preventDefault()}
          onMouseMove={() => {
            pointerMoved.current = true;
          }}
          className="min-h-0 flex-1 overflow-y-auto border-t border-[var(--border)] px-2 py-1.5"
        >
          {shown.map((choice, index) => (
            <ConversationRewindChoice
              key={choice.item.id}
              choice={choice}
              index={index}
              active={index === current}
              onHover={hover}
              onPick={pick}
            />
          ))}
          {shown.length === 0 && (
            <p className="px-2.5 py-6 text-center text-[12px] text-[var(--text-muted)]">
              {query.trim() ? "No prompt here matches." : "There's no prompt to go back to yet."}
            </p>
          )}
          {more && (
            <div className="px-2.5 py-3 text-center">
              <button
                type="button"
                disabled={loadingEarlier}
                onClick={onEarlier}
                className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)] disabled:opacity-50"
              >
                {loadingEarlier ? "Loading…" : "Show earlier prompts"}
              </button>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-5 py-2.5 text-[11px] text-[var(--text-muted)]">
          <span>↑↓ to choose · ↵ to rewind · esc to cancel</span>
        </div>
      </div>
    </Modal>
  );
}

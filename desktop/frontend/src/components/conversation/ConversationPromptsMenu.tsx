import { useContext, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { inOwnWords } from "../../conversation/ownWords";
import { promptLabel, promptsWith } from "../../conversation/promptLabel";
import { isImeComposing } from "../../imeComposing";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { ConversationPromptOption } from "./ConversationPromptOption";
import { ConversationScopeContext } from "./conversationScope";
import type { ListedPrompt } from "./ConversationPromptList";

/** More prompts than this get a field to filter them. */
const UNFILTERED = 10;

// The chat's prompts in their order, a line each, opened at the one being read.
// The arrows move through them whether or not there's a field to type in, which
// keeps the focus.
export function ConversationPromptsMenu({
  anchor,
  bounds,
  prompts,
  reading,
  onGo,
  onClose,
}: {
  anchor: HTMLElement;
  bounds: HTMLElement | null;
  prompts: ListedPrompt[];
  reading?: string;
  onGo: (row: string) => void;
  onClose: () => void;
}) {
  const filters = prompts.length > UNFILTERED;
  const [query, setQuery] = useState("");
  const own = useContext(ConversationScopeContext)?.own;
  const labelled = useMemo(
    () =>
      prompts.map(({ row, item: sent }) => {
        const item = inOwnWords(sent, own);
        return { row, item, ...promptLabel(item.text) };
      }),
    [prompts, own],
  );
  const shown = useMemo(() => (filters ? promptsWith(labelled, query) : labelled), [filters, labelled, query]);
  const [picked, setPicked] = useState(() => prompts.find(({ item }) => item.id === reading)?.row ?? prompts.at(-1)?.row);
  const at = Math.max(0, shown.findIndex(({ row }) => row === picked));
  const active = shown[at];
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    (field.current ?? list.current)?.focus({ preventScroll: true });
    list.current?.querySelector("[data-active]")?.scrollIntoView({ block: "center" });
  }, []);

  const move = (to: number) => {
    const next = shown[(to + shown.length) % shown.length];
    if (!next) return;
    setPicked(next.row);
    list.current?.querySelector(`[data-prompt="${CSS.escape(next.row)}"]`)?.scrollIntoView({ block: "nearest" });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (isImeComposing(e)) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") move(at + (e.key === "ArrowDown" ? 1 : -1));
    else if (e.key === "Enter" && active) onGo(active.row);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const control = { "aria-controls": id, "aria-activedescendant": active && `${id}-${active.row}` };
  return (
    <ContextMenuShell anchor={anchor} align="end" bounds={bounds} onClose={onClose}>
      <div className="w-[min(380px,80vw)]" onKeyDown={onKeyDown}>
        {filters && (
          <input
            ref={field}
            role="combobox"
            aria-expanded
            aria-label="Filter prompts"
            {...control}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter prompts"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            className="mb-1 block w-full border-b border-[var(--border)] bg-transparent px-3 pb-2 pt-1 text-[12px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
        )}
        <div
          ref={list}
          id={id}
          role="listbox"
          aria-label="Your prompts"
          tabIndex={-1}
          {...(filters ? {} : control)}
          className="max-h-[min(360px,50vh)] overflow-y-auto outline-none"
        >
          {shown.map(({ row, item, label, video }) => (
            <ConversationPromptOption
              key={row}
              id={`${id}-${row}`}
              row={row}
              label={label}
              video={video}
              at={item.at}
              reading={item.id === reading}
              active={row === active?.row}
              onPoint={() => setPicked(row)}
              onGo={() => onGo(row)}
            />
          ))}
          {shown.length === 0 && <p className="px-3 py-1.5 text-[11px] text-[var(--text-muted)]">No matches</p>}
        </div>
      </div>
    </ContextMenuShell>
  );
}

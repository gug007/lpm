import { useEffect, useRef } from "react";
import { enterHint } from "../../shortcutHints";
import { GlobeIcon, SearchIcon, XIcon, ZapIcon } from "../icons";
import type { AddressSuggestion } from "./addressSuggestions";
import { MarkedText } from "./MarkedText";

interface AddressSuggestionRowProps {
  id: string;
  item: AddressSuggestion;
  chosen: boolean;
  onPoint: () => void;
  onOpen: () => void;
  onForget: () => void;
}

export function AddressSuggestionRow({ id, item, chosen, onPoint, onOpen, onForget }: AddressSuggestionRowProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chosen) rowRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [chosen]);
  const Icon = { service: ZapIcon, page: GlobeIcon, search: SearchIcon }[item.kind];

  return (
    <div
      ref={rowRef}
      id={id}
      role="option"
      aria-selected={chosen}
      onMouseMove={chosen ? undefined : onPoint}
      onClick={onOpen}
      className={`group flex h-[31px] cursor-default items-center gap-2.5 pl-3 pr-2 text-xs ${
        chosen ? "bg-[var(--bg-hover)] text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
      }`}
    >
      <span
        className={`flex shrink-0 [&>svg]:h-[13px] [&>svg]:w-[13px] ${item.kind === "service" ? "text-[var(--accent-green-text)]" : "text-[var(--text-muted)]"}`}
      >
        <Icon />
      </span>
      <span className="min-w-0 shrink-0 truncate" style={{ maxWidth: item.note ? "65%" : "100%" }}>
        <MarkedText text={item.text} marks={item.textMarks} />
      </span>
      <span className="min-w-0 flex-1 truncate text-[11px] text-[var(--text-muted)]">
        <MarkedText text={item.note} marks={item.noteMarks} />
      </span>
      {item.kind === "page" && (
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            onForget();
          }}
          title="Remove from the list"
          aria-label={`Remove ${item.text} from the list`}
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] [&>svg]:h-3 [&>svg]:w-3 ${chosen ? "" : "invisible"}`}
        >
          <XIcon />
        </button>
      )}
      <span aria-hidden className={`shrink-0 text-[11px] text-[var(--text-muted)] ${chosen ? "" : "invisible"}`}>
        {enterHint()}
      </span>
    </div>
  );
}

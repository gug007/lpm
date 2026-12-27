import { useState } from "react";
import { createPortal } from "react-dom";
import { List } from "lucide-react";
import type { PromptItem } from "../../conversation/types";
import { ConversationPromptsMenu } from "./ConversationPromptsMenu";

/** A prompt in the chat, and the row it's drawn in. */
export interface ListedPrompt {
  row: string;
  item: PromptItem;
}

const LABEL = "List your prompts";

// Before the steps from prompt to prompt: a click lists them all, to go straight
// to one. `reading` is the prompt on the line.
export function ConversationPromptList({
  prompts,
  reading,
  onGo,
}: {
  prompts: ListedPrompt[];
  reading?: string;
  onGo: (row: string) => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const host = anchor?.closest<HTMLElement>(".conversation-surface") ?? null;
  const close = () => {
    // The menu goes with the focus in it: back to the button, unless a click
    // elsewhere takes it.
    if (anchor?.isConnected) anchor.focus({ preventScroll: true });
    setAnchor(null);
  };
  const menu = anchor && (
    <ConversationPromptsMenu
      anchor={anchor}
      bounds={host}
      prompts={prompts}
      reading={reading}
      onGo={(row) => {
        close();
        onGo(row);
      }}
      onClose={close}
    />
  );
  return (
    <>
      <button
        type="button"
        aria-label={LABEL}
        title={LABEL}
        aria-haspopup="listbox"
        aria-expanded={anchor !== null}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        className={`mr-0.5 flex size-6 items-center justify-center rounded-md hover:text-[var(--text-primary)] ${
          anchor ? "bg-[var(--bg-active)] text-[var(--text-primary)]" : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
        }`}
      >
        <List size={14} aria-hidden="true" />
      </button>
      {menu && (host ? createPortal(menu, host) : menu)}
    </>
  );
}

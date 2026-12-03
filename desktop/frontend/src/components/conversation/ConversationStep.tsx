import { useEffect, useState } from "react";
import { copyToClipboard } from "../../copyToClipboard";
import type { ToolItem } from "../../conversation/types";
import { LineCounts } from "../LineCounts";
import { ConversationDot, dotTone } from "./ConversationDot";
import { ConversationFoldRow } from "./ConversationFoldRow";
import type { ConversationMenuItem } from "./ConversationMenu";
import { ConversationStepDetail } from "./ConversationStepDetail";
import { FAILED_TINT, MONO, useConversationScope, useConversationState } from "./conversationScope";
import { useConversationMenu } from "./useConversationMenu";

function stepText(item: ToolItem): string {
  return [item.verb, item.subject, item.note && `· ${item.note}`].filter(Boolean).join(" ");
}

// One thing the agent did, on one line of its card; a click opens what it was
// given and what came back. A failed call opens itself.
export function ConversationStep({ item }: { item: ToolItem }) {
  const { openFile } = useConversationScope();
  const { live } = useConversationState();
  const failed = item.state === "failed";
  const [open, setOpen] = useState(failed);
  const { onContextMenu, menu } = useConversationMenu();
  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

  const copy = (text: string) => void copyToClipboard(text);
  const menuItems: ConversationMenuItem[] = [{ label: "Copy", onClick: () => copy(stepText(item)) }];
  if (item.what === "run" && item.subject) menuItems.push({ label: "Copy command", onClick: () => copy(item.subject!) });
  if (item.path) {
    menuItems.push({ label: "Copy path", onClick: () => copy(item.path!) });
    menuItems.push({ label: "Open file", onClick: () => openFile(item.path!) });
  }
  return (
    <div className={failed ? FAILED_TINT : undefined}>
      <ConversationFoldRow open={open} onToggle={() => setOpen((was) => !was)} onContextMenu={onContextMenu}>
        <ConversationDot tone={dotTone(item.state, live)} />
        <span className="shrink-0 text-[var(--text-secondary)]">{item.verb}</span>
        {item.subject && (
          <span className={`min-w-0 truncate text-[var(--text-primary)] ${item.code ? MONO : ""}`}>{item.subject}</span>
        )}
        {item.note && (
          <span
            className={`min-w-0 shrink truncate ${failed ? "text-[var(--accent-red-text)]" : "text-[var(--text-muted)]"}`}
          >
            · {item.note}
          </span>
        )}
        {(item.added !== undefined || item.removed !== undefined) && (
          <LineCounts added={item.added ?? 0} removed={item.removed ?? 0} className="shrink-0 font-mono text-xs font-semibold" />
        )}
      </ConversationFoldRow>
      {open && <ConversationStepDetail item={item} />}
      {menu(menuItems)}
    </div>
  );
}

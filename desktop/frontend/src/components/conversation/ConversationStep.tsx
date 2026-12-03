import { memo } from "react";
import { copyToClipboard } from "../../copyToClipboard";
import type { ToolItem } from "../../conversation/types";
import { LineCounts } from "../LineCounts";
import { ConversationMark, markTone } from "./ConversationMark";
import { ConversationEditPreview } from "./ConversationEditPreview";
import { ConversationFoldRow } from "./ConversationFoldRow";
import type { ConversationMenuItem } from "./ConversationMenu";
import { ConversationStepClock } from "./ConversationStepClock";
import { ConversationStepDetail } from "./ConversationStepDetail";
import { ConversationStepTail } from "./ConversationStepTail";
import { FAILED_TINT, MONO, useConversationScope, useConversationState } from "./conversationScope";
import { useConversationMenu } from "./useConversationMenu";
import { useKept } from "./useKept";

function stepText(item: ToolItem): string {
  return [item.verb, item.subject, item.note && `· ${item.note}`].filter(Boolean).join(" ");
}

// One thing the agent did, on one line of its card; a click opens what it was
// given and what came back. A failed call opens itself.
export const ConversationStep = memo(function ConversationStep({ item }: { item: ToolItem }) {
  const { openFile } = useConversationScope();
  const live = useConversationState((state) => state.live);
  const previewed = useConversationState((state) => state.preview === item.id);
  const failed = item.state === "failed";
  const tone = markTone(item.state, live);
  const running = tone === "running" && item.what === "run";
  const verb = tone === "stopped" ? (item.past ?? item.verb) : item.verb;
  const note = tone === "stopped" ? [item.note, "stopped"].filter(Boolean).join(" · ") : item.note;
  // Kept apart once it failed, so a step that fails opens again.
  const [open, setOpen] = useKept(`step:${item.id}${failed ? ":failed" : ""}`, failed);
  const { onContextMenu, menu } = useConversationMenu();

  const copy = (text: string) => void copyToClipboard(text);
  const menuItems: ConversationMenuItem[] = [{ label: "Copy", onClick: () => copy(stepText(item)) }];
  if (item.what === "run" && item.subject) menuItems.push({ label: "Copy command", onClick: () => copy(item.subject!) });
  if (item.path) {
    menuItems.push({ label: "Copy path", onClick: () => copy(item.path!) });
    menuItems.push({ label: "Open file", onClick: () => openFile(item.path!) });
  }
  return (
    <div className={failed ? FAILED_TINT : undefined}>
      <ConversationFoldRow open={open} onToggle={() => setOpen(!open)} onContextMenu={onContextMenu}>
        <ConversationMark tone={tone} />
        <span className="shrink-0 text-[var(--text-secondary)]">{verb}</span>
        {item.subject && (
          <span className={`min-w-0 truncate text-[var(--text-primary)] ${item.code ? MONO : ""}`}>{item.subject}</span>
        )}
        {note && (
          <span
            className={`min-w-0 shrink truncate ${failed ? "text-[var(--accent-red-text)]" : "text-[var(--text-muted)]"}`}
          >
            · {note}
          </span>
        )}
        {(item.added !== undefined || item.removed !== undefined) && (
          <LineCounts added={item.added ?? 0} removed={item.removed ?? 0} className="shrink-0 font-mono text-xs font-semibold" />
        )}
        {running && item.at !== undefined && <ConversationStepClock since={item.at} />}
      </ConversationFoldRow>
      {running && <ConversationStepTail lines={item.tail ?? []} />}
      {open ? <ConversationStepDetail item={item} /> : previewed && <ConversationEditPreview item={item} />}
      {menu(menuItems)}
    </div>
  );
});

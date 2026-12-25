import { memo, type ReactNode } from "react";
import { copyToClipboard } from "../../copyToClipboard";
import { useDetailedChat } from "../../conversation/chatView";
import { showsDiff } from "../../conversation/preview";
import type { ToolItem } from "../../conversation/types";
import { LineCounts } from "../LineCounts";
import { ConversationMark, markTone } from "./ConversationMark";
import { ConversationEditPreview } from "./ConversationEditPreview";
import { ConversationFoldRow } from "./ConversationFoldRow";
import type { ConversationMenuItem } from "./ConversationMenu";
import { ConversationStepClock } from "./ConversationStepClock";
import { ConversationStepDetail } from "./ConversationStepDetail";
import { ConversationStepLink } from "./ConversationStepLink";
import { ConversationStepTail } from "./ConversationStepTail";
import { MONO, useConversationScope, useConversationState } from "./conversationScope";
import { useConversationMenu } from "./useConversationMenu";
import { useStepTones } from "./stepLine";
import { stepKey, useKept } from "./useKept";

function stepText(item: ToolItem): string {
  return [item.verb, item.subject, item.note && `· ${item.note}`].filter(Boolean).join(" ");
}

const folderOf = (path: string) => path.slice(0, path.lastIndexOf("/") + 1);

// One thing the agent did, on one line of its card; a click opens what it was
// given and what came back. A failed call stays shut: its note says why, and only
// its mark is red, since most failures are ones the agent gets past. The
// detailed chat opens an edit to its diff.
export const ConversationStep = memo(function ConversationStep({ item, aside }: { item: ToolItem; aside?: ReactNode }) {
  const { openFile, relative } = useConversationScope();
  const live = useConversationState((state) => state.live);
  const previewed = useConversationState((state) => state.preview === item.id);
  const tone = markTone(item.state, live, item.retried);
  const retried = tone === "retried";
  const running = tone === "running" && item.what === "run";
  const verb = tone === "stopped" ? (item.past ?? item.verb) : item.verb;
  const note = tone === "stopped" ? [item.note, "stopped"].filter(Boolean).join(" · ") : item.note;
  const opens = useDetailedChat() && showsDiff(item);
  const [open, setOpen] = useKept(stepKey(item.id), opens);
  const tones = useStepTones();
  // A failure put right recedes.
  const lead = retried ? tones.note : tones.lead;
  const subject = retried ? tones.lead : tones.subject;
  const folder = item.sharesName && item.path ? folderOf(relative(item.path)) : "";
  const { onContextMenu, menu } = useConversationMenu();

  const copy = (text: string) => void copyToClipboard(text);
  const menuItems: ConversationMenuItem[] = [{ label: "Copy", onClick: () => copy(stepText(item)) }];
  if (item.what === "run" && item.subject) menuItems.push({ label: "Copy command", onClick: () => copy(item.subject!) });
  if (item.path) {
    menuItems.push({ label: "Copy path", onClick: () => copy(item.path!) });
    menuItems.push({ label: "Open file", onClick: () => openFile(item.path!) });
  }
  if (item.link) menuItems.push({ label: "Copy link", onClick: () => copy(item.link!) });
  const ends = item.link ? (
    <>
      <ConversationStepLink url={item.link} name={item.subject} />
      {aside}
    </>
  ) : (
    aside
  );
  return (
    <div>
      <ConversationFoldRow open={open} onToggle={() => setOpen(!open)} onContextMenu={onContextMenu} aside={ends}>
        <ConversationMark tone={tone} />
        <span className={`shrink-0 ${lead}`}>{verb}</span>
        {item.subject && (
          <span className={`min-w-0 truncate ${folder ? "max-w-[70%] shrink-0" : ""} ${subject} ${item.code ? MONO : ""}`}>
            {item.subject}
          </span>
        )}
        {folder && (
          <span dir="rtl" title={item.path} className={`min-w-0 truncate ${tones.note}`}>
            <bdi>{folder}</bdi>
          </span>
        )}
        {note && <span className={`max-w-max shrink-0 grow basis-[35%] truncate ${tones.note}`}>· {note}</span>}
        {(item.added !== undefined || item.removed !== undefined) && (
          <LineCounts added={item.added ?? 0} removed={item.removed ?? 0} className="shrink-0 font-mono text-xs font-semibold" />
        )}
        {running && item.at !== undefined && <ConversationStepClock since={item.at} />}
      </ConversationFoldRow>
      {running && <ConversationStepTail command={item.command} lines={item.tail ?? []} />}
      {open ? <ConversationStepDetail item={item} calm={opens} /> : previewed && <ConversationEditPreview item={item} />}
      {menu(menuItems)}
    </div>
  );
});

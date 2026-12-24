import { BookmarkPlus, GitFork, History, Pencil } from "lucide-react";
import { copyToClipboard } from "../../copyToClipboard";
import { clockLabel } from "../../sendLater/time";
import { useCommandsOpen } from "../../store/commandsOpen";
import { rewindsTo } from "../../conversation/rewindChoices";
import type { PromptItem } from "../../conversation/types";
import { ConversationEntryActions, type EntryAction } from "./ConversationEntryActions";
import { ConversationImage } from "./ConversationImage";
import { ConversationPinMark } from "./ConversationPinMark";
import { ConversationPromptBubble } from "./ConversationPromptBubble";
import { ConversationPromptEdit } from "./ConversationPromptEdit";
import { ConversationPromptOrigin } from "./ConversationPromptOrigin";
import { copyAction } from "./copyAction";
import { useConversationScope, useConversationState } from "./conversationScope";
import { useConversationMenu } from "./useConversationMenu";
import { editKey } from "./keptFolds";
import { useKept } from "./useKept";
import { useMessagePin } from "./useMessagePin";
import { useWholePrompt } from "./useWholePrompt";

const ON_HOVER = "opacity-0 transition-opacity group-focus-within/entry:opacity-100 group-hover/entry:opacity-100";
const SHOWN_ON_HOVER = `-my-1 ${ON_HOVER}`;

// What the person asked, on the right, with where it came from, and when they
// asked it once the pointer is over it. Its actions sit under it beside the
// time; Edit opens it in the composer, in its place.
export function ConversationPrompt({ item }: { item: PromptItem }) {
  const { projectName, fork } = useConversationScope();
  const [editing, setEditing] = useKept(editKey(item.id));
  const rewind = useConversationState((state) => state.rewind);
  const { onContextMenu, menu } = useConversationMenu();
  const pin = useMessagePin(item);
  const whole = useWholePrompt(item);
  const said = item.text.trim() !== "";
  const edit = () => whole.use(() => setEditing(true));
  const rewindHere = rewind && rewindsTo(item.text) ? () => rewind(item) : undefined;
  const forkHere = fork && (() => fork(item.id));
  const saveAsSkill = () => whole.use((text) => useCommandsOpen.getState().request(projectName, text));
  const images = Array.from({ length: item.images ?? 0 }, (_, i) => i);
  const pictures = images.length > 0 && (
    <div className="-mx-1.5 mb-1.5 mt-0.5 flex flex-wrap justify-end gap-1.5">
      {images.map((i) => (
        <ConversationImage key={i} item={item.id} index={i} />
      ))}
    </div>
  );

  if (editing && said && whole.text !== null) {
    return (
      <div className="flex flex-col items-end gap-1 pl-[18%]">
        <ConversationPromptEdit item={item} text={whole.text} pictures={pictures} onClose={() => setEditing(false)} />
      </div>
    );
  }

  const actions: EntryAction[] = said
    ? [
        copyAction(() => whole.text ?? whole.load()),
        { label: "Edit and resend", icon: Pencil, onClick: edit },
        ...(rewindHere ? [{ label: "Rewind to here", icon: History, onClick: rewindHere }] : []),
        ...(forkHere ? [{ label: "Fork session", icon: GitFork, onClick: forkHere }] : []),
        { label: "Save as skill", icon: BookmarkPlus, onClick: saveAsSkill },
        ...(pin.action ? [pin.action] : []),
      ]
    : [];
  return (
    <div className="group/entry flex flex-col items-end gap-1 pl-[18%]">
      <div data-entry={item.id} className="relative min-w-0 max-w-full">
        <ConversationPinMark pin={pin} className="-left-6 top-3" />
        <ConversationPromptBubble
          id={item.id}
          text={item.text}
          whole={item.cut ? whole : undefined}
          prompt={item.id}
          images={pictures}
          onContextMenu={said ? onContextMenu : undefined}
        />
      </div>
      <div className="flex min-h-5 max-w-full items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
        {actions.length > 0 && <ConversationEntryActions inline className={SHOWN_ON_HOVER} actions={actions} />}
        {item.origin && <ConversationPromptOrigin origin={item.origin} />}
        {item.at !== undefined && (
          <span className={`flex shrink-0 items-center gap-1.5 ${ON_HOVER}`}>
            {item.origin && <span aria-hidden="true">·</span>}
            {clockLabel(item.at)}
          </span>
        )}
      </div>
      {menu([
        ...(pin.item ? [pin.item] : []),
        { label: "Copy", onClick: () => whole.use((text) => void copyToClipboard(text)) },
        { label: "Edit and resend", onClick: edit },
        ...(rewindHere ? [{ label: "Rewind to here", onClick: rewindHere }] : []),
        { label: "Save as skill", onClick: saveAsSkill, group: true },
        ...(forkHere ? [{ label: "Fork session", onClick: forkHere }] : []),
      ])}
    </div>
  );
}

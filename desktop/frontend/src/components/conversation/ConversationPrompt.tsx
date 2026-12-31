import { BookmarkPlus, GitFork, History, Pencil } from "lucide-react";
import { copyToClipboard } from "../../copyToClipboard";
import { clockLabel } from "../../sendLater/time";
import { useCommandsOpen } from "../../store/commandsOpen";
import { rewindsTo } from "../../conversation/rewindChoices";
import { inOwnWords } from "../../conversation/ownWords";
import type { PromptItem } from "../../conversation/types";
import { ConversationEntryActions, type EntryAction } from "./ConversationEntryActions";
import { ConversationOwnChips } from "./ConversationOwnChips";
import { ConversationPinMark } from "./ConversationPinMark";
import { ConversationPromptBubble } from "./ConversationPromptBubble";
import { ConversationPromptEdit } from "./ConversationPromptEdit";
import { ConversationPromptOrigin } from "./ConversationPromptOrigin";
import { ConversationPromptPictures } from "./ConversationPromptPictures";
import { ConversationSentWith } from "./ConversationSentWith";
import { copyAction } from "./copyAction";
import { useConversationScope, useConversationState } from "./conversationScope";
import { useConversationMenu } from "./useConversationMenu";
import { editKey } from "./keptFolds";
import { useKept } from "./useKept";
import { useMessagePin } from "./useMessagePin";
import { useWholePrompt } from "./useWholePrompt";

const SHOWN_ON_HOVER =
  "-my-1 opacity-0 transition-opacity group-focus-within/entry:opacity-100 group-hover/entry:opacity-100";

// What the person asked, on the right, with when they asked it beside it and
// where it came from, or what else lpm sent with it, under it. Its actions show
// over the gap below while the pointer or the focus is on it, so they keep no
// row of their own, or in the row under it; Edit opens it in the composer, in
// its place.
export function ConversationPrompt({ item }: { item: PromptItem }) {
  const { projectName, fork, own: words } = useConversationScope();
  const own = words?.isIn(item.text) ? words : undefined;
  const [editing, setEditing] = useKept(editKey(item.id));
  const rewind = useConversationState((state) => state.rewind);
  const { onContextMenu, menu } = useConversationMenu();
  const pin = useMessagePin(inOwnWords(item, words));
  const whole = useWholePrompt(item);
  const shown = own ? { ...whole, text: own.text, use: (go: (text: string) => void) => go(own.text) } : whole;
  const said = item.text.trim() !== "";
  const edit = () => whole.use(() => setEditing(true));
  const rewindHere = rewind && rewindsTo(item.text) ? () => rewind(item) : undefined;
  const forkHere = fork && (() => fork(item.id));
  const saveAsSkill = () => shown.use((text) => useCommandsOpen.getState().request(projectName, text));
  const pictures = own?.attached.length ? (
    <ConversationOwnChips attached={own.attached} />
  ) : (
    !!item.images && <ConversationPromptPictures key={item.images} item={item.id} count={item.images} />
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
        copyAction(() => shown.text ?? shown.load()),
        { label: "Edit and resend", icon: Pencil, onClick: edit },
        ...(rewindHere ? [{ label: "Rewind to here", icon: History, onClick: rewindHere }] : []),
        ...(forkHere ? [{ label: "Fork session", icon: GitFork, onClick: forkHere }] : []),
        { label: "Save as skill", icon: BookmarkPlus, onClick: saveAsSkill },
        ...(pin.action ? [pin.action] : []),
      ]
    : [];
  const under = own || item.origin;
  const inline = actions.length > 0 && <ConversationEntryActions inline className={SHOWN_ON_HOVER} actions={actions} />;
  return (
    <div className="group/entry flex flex-col items-end gap-1">
      <div className="flex w-full items-end justify-end gap-2">
        {item.at !== undefined && (
          <span className={`shrink-0 pb-2.5 text-[11px] leading-4 tabular-nums text-[var(--text-muted)] ${pin.pinned ? "mr-5" : ""}`}>
            {clockLabel(item.at)}
          </span>
        )}
        <div data-entry={item.id} className="relative min-w-0 max-w-[82%]">
          <ConversationPinMark pin={pin} className="-left-6 top-3" />
          <ConversationPromptBubble
            id={item.id}
            text={own?.text ?? item.text}
            whole={item.cut && !own ? whole : undefined}
            prompt={item.id}
            images={pictures}
            onContextMenu={said ? onContextMenu : undefined}
          />
          {!under && actions.length > 0 && (
            <ConversationEntryActions className="right-0 top-full -mt-1" tips="bottom" actions={actions} />
          )}
        </div>
      </div>
      {item.origin && !own && (
        <div className="flex min-h-5 max-w-[82%] items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          {inline}
          <ConversationPromptOrigin origin={item.origin} />
        </div>
      )}
      {own && <ConversationSentWith id={item.id} label={own.sentWith} whole={whole} aside={inline} />}
      {menu([
        ...(pin.item ? [pin.item] : []),
        { label: "Copy", onClick: () => shown.use((text) => void copyToClipboard(text)) },
        { label: "Edit and resend", onClick: edit },
        ...(rewindHere ? [{ label: "Rewind to here", onClick: rewindHere }] : []),
        { label: "Save as skill", onClick: saveAsSkill, group: true },
        ...(forkHere ? [{ label: "Fork session", onClick: forkHere }] : []),
      ])}
    </div>
  );
}

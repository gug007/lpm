import { History, Pencil } from "lucide-react";
import { copyToClipboard } from "../../copyToClipboard";
import { clockLabel } from "../../sendLater/time";
import type { PromptItem } from "../../conversation/types";
import { ConversationEntryActions } from "./ConversationEntryActions";
import { ConversationImage } from "./ConversationImage";
import { ConversationPromptEdit } from "./ConversationPromptEdit";
import { copyAction } from "./copyAction";
import { BUBBLE, LINK_BUTTON, useConversationState } from "./conversationScope";
import { useConversationMenu } from "./useConversationMenu";
import { useKept } from "./useKept";

const FOLD_LINES = 12;

// What the person asked, on the right, with when they asked it. Edit opens it
// in the composer, in its place.
export function ConversationPrompt({ item }: { item: PromptItem }) {
  const [editing, setEditing] = useKept(`edit:${item.id}`);
  const edit = () => setEditing(true);
  const rewind = useConversationState((state) => state.rewind);
  const rewindHere = rewind && (() => rewind(item));
  const [whole, setWhole] = useKept(`prompt:${item.id}`);
  const { onContextMenu, menu } = useConversationMenu();
  const long = item.text.split("\n").length > FOLD_LINES || item.text.length > FOLD_LINES * 80;
  const images = Array.from({ length: item.images ?? 0 }, (_, i) => i);
  return (
    <div className="flex flex-col items-end gap-1 pl-[18%]">
      {images.length > 0 && (
        <div className="flex max-w-full gap-1.5 overflow-x-auto">
          {images.map((i) => (
            <ConversationImage key={i} item={item.id} index={i} />
          ))}
        </div>
      )}
      {item.text && editing && <ConversationPromptEdit item={item} onClose={() => setEditing(false)} />}
      {item.text && !editing && (
        <div
          onContextMenu={onContextMenu}
          className={`group/entry relative max-w-full select-text whitespace-pre-wrap break-words rounded-[18px] px-3.5 py-2 text-sm leading-[1.45] text-[var(--text-primary)] ${BUBBLE}`}
        >
          <ConversationEntryActions
            className="right-full top-1/2 -translate-y-1/2 pr-1.5"
            actions={[
              copyAction(() => item.text),
              { label: "Edit and resend", icon: Pencil, onClick: edit },
              ...(rewindHere ? [{ label: "Rewind to here", icon: History, onClick: rewindHere }] : []),
            ]}
          />
          <p className={long && !whole ? "line-clamp-[12]" : ""}>{item.text}</p>
          {long && (
            <button
              type="button"
              onClick={() => setWhole(!whole)}
              className={`mt-1 ${LINK_BUTTON}`}
            >
              {whole ? "Show less" : "Show more"}
            </button>
          )}
        </div>
      )}
      {item.at !== undefined && !editing && <span className="text-[11px] text-[var(--text-muted)]">{clockLabel(item.at)}</span>}
      {menu([
        { label: "Copy", onClick: () => void copyToClipboard(item.text) },
        { label: "Edit and resend", onClick: edit },
        ...(rewindHere ? [{ label: "Rewind to here", onClick: rewindHere }] : []),
      ])}
    </div>
  );
}

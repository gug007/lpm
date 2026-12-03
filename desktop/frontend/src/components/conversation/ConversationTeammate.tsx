import { Users } from "lucide-react";
import { plainText } from "../../conversation/plainText";
import { teammateAccent, teammateName } from "../../conversation/teammates";
import type { TeammateMessage } from "../../conversation/types";
import { clockLabel } from "../../sendLater/time";
import { ConversationEntryActions } from "./ConversationEntryActions";
import { ConversationTeammateBody } from "./ConversationTeammateBody";
import { ConversationTeammateName } from "./ConversationTeammateName";
import { ConversationTeammateState } from "./ConversationTeammateState";
import { copyAction } from "./copyAction";
import { FAILED_RING, LINK_BUTTON, SURFACE, useFold } from "./conversationScope";

// Past about three lines of the column, it folds to them.
const FOLD_CHARS = 280;

// What another Claude session on the team sent: who, how its turn went, and
// what it wrote. It isn't the person's, so it sits in the agent's column, and
// there's nothing to edit or rewind to.
export function ConversationTeammate({ id, message, at }: { id: string; message: TeammateMessage; at?: number }) {
  const [open, toggle] = useFold(`teammate:${id}`);
  const accent = teammateAccent(message);
  const name = teammateName(message);
  const text = message.text ?? "";
  const failed = message.state === "failed";
  const long = !failed && (text.length > FOLD_CHARS || text.trim().includes("\n"));
  return (
    <section
      aria-label={`From ${name}`}
      className={`flex min-w-0 flex-col gap-1.5 rounded-xl px-3 py-2.5 ${SURFACE} ${failed ? FAILED_RING : ""}`}
    >
      <div className="flex min-w-0 items-center gap-2 text-[13px]">
        <Users size={14} aria-hidden="true" className="shrink-0" style={{ color: `var(--accent-${accent})` }} />
        <ConversationTeammateName message={message} className="min-w-0 truncate font-semibold" />
        <ConversationTeammateState state={message.state} />
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          {at !== undefined && <span className="text-xs tabular-nums text-[var(--text-muted)]">{clockLabel(at)}</span>}
          {text && <ConversationEntryActions inline className="-my-1 -mr-1" actions={[copyAction(() => text)]} />}
        </span>
      </div>
      {message.summary && (
        <p className="select-text break-words text-[13px] font-semibold text-[var(--text-primary)]">{message.summary}</p>
      )}
      {text && long && !open && (
        <p className="line-clamp-3 select-text break-words text-sm text-[var(--text-primary)]">{plainText(text)}</p>
      )}
      {text && (!long || open) && <ConversationTeammateBody text={text} failed={failed} className="-my-1 min-w-0" />}
      {long && (
        <button type="button" aria-expanded={open} onClick={toggle} className={`self-start ${LINK_BUTTON}`}>
          {open ? "Show less" : "Show all"}
        </button>
      )}
    </section>
  );
}

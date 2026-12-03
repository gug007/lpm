import { plainText } from "../../conversation/plainText";
import { teammateAccent, teammateGist } from "../../conversation/teammates";
import type { TeammateMessage } from "../../conversation/types";
import { ConversationEntryActions } from "./ConversationEntryActions";
import { ConversationFoldRow } from "./ConversationFoldRow";
import { ConversationMark } from "./ConversationMark";
import { ConversationTeammateBody } from "./ConversationTeammateBody";
import { ConversationTeammateName } from "./ConversationTeammateName";
import { copyAction } from "./copyAction";
import { FAILED_TINT, useFold } from "./conversationScope";

// One message among those delivered together: its sender, how its turn went
// and its first words. It opens to the whole of it.
export function ConversationTeammateRow({ id, message }: { id: string; message: TeammateMessage }) {
  const [open, toggle] = useFold(`teammate:${id}`);
  const accent = teammateAccent(message);
  const failed = message.state === "failed";
  const text = message.text ?? "";
  const gist = plainText(teammateGist(message));
  return (
    <div className={failed ? FAILED_TINT : undefined}>
      <ConversationFoldRow open={open} onToggle={toggle}>
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ background: `var(--accent-${accent})` }}
        />
        <ConversationTeammateName message={message} className="shrink-0 font-semibold" />
        {message.state === "finished" && <ConversationMark tone="done" />}
        {failed && <ConversationMark tone="failed" />}
        {gist && (
          <span className={`min-w-0 flex-1 truncate ${failed ? "text-[var(--accent-red-text)]" : "text-[var(--text-muted)]"}`}>
            {gist}
          </span>
        )}
        {!gist && message.state === "idle" && <span className="text-[var(--text-muted)]">went idle</span>}
      </ConversationFoldRow>
      {open && text && (
        <div className="flex min-w-0 flex-col gap-1 px-3 pb-2.5 pl-7">
          <ConversationTeammateBody text={text} failed={failed} className="min-w-0" />
          <ConversationEntryActions inline className="-ml-1" actions={[copyAction(() => text)]} />
        </div>
      )}
    </div>
  );
}

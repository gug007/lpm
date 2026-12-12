import { MessageSquare } from "lucide-react";
import { providerMeta } from "../../agentStatus";
import { count } from "../../count";
import { sendSaved, useSavedCount } from "../../store/reviewComments";
import { BTN_PRIMARY_TONE } from "../ui/buttons";
import { FLOATING_PILL, FLOATING_SURFACE, useConversationScope } from "./conversationScope";

// The comments left on the project's changes, here or in Review changes, and
// the way to hand them all to this tab's agent as one message. Sits over the
// jump-to-latest pill when that shows.
export function ConversationCommentsPill({ lifted }: { lifted: boolean }) {
  const { projectName, session, send } = useConversationScope();
  const saved = useSavedCount(projectName);
  if (saved === 0) return null;
  const agent = providerMeta(session.provider).short;
  return (
    <div
      className={`${FLOATING_PILL} ${FLOATING_SURFACE} ${lifted ? "bottom-12" : "bottom-3"} h-8 max-w-[calc(100%-2rem)] gap-2 pl-3 pr-1 text-[var(--text-primary)]`}
    >
      <MessageSquare size={13} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
      <span className="shrink-0 tabular-nums">{count(saved, "comment", "comments")}</span>
      <button
        type="button"
        title={`Send every comment to ${agent} as one message`}
        onClick={() => sendSaved(projectName, send)}
        className={`h-6 shrink-0 rounded-full px-3 ${BTN_PRIMARY_TONE}`}
      >
        Send to {agent}
      </button>
    </div>
  );
}

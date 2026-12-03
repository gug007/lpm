import { useMemo } from "react";
import { AgentConversationRewound } from "../../../bridge/commands";
import { rewindAgent, rewindPlan } from "../../conversation/rewind";
import type { ConversationItem, PromptItem } from "../../conversation/types";
import { toast } from "../../notifications/toast";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { useConversationScope } from "./conversationScope";

const files = (n: number) => `${n} ${n === 1 ? "file" : "files"}`;

// Asks before going back to before a prompt, saying what that undoes, then has
// Claude Code rewind and puts the prompt back in the composer.
export function ConversationRewind({
  terminalId,
  item,
  items,
  onClose,
}: {
  terminalId: string;
  item: PromptItem | null;
  items: ConversationItem[];
  onClose: () => void;
}) {
  const { edit, projectName, session } = useConversationScope();
  const plan = useMemo(() => (item ? rewindPlan(items, item.id) : null), [item, items]);
  const changed = plan?.changed ?? 0;
  const run = (code: boolean) => {
    if (!plan) return;
    onClose();
    const id = toast.loading("Rewinding…");
    rewindAgent(terminalId, plan, code).then(
      () => {
        if (item) AgentConversationRewound(projectName, session.provider, session.sessionId, item.id).catch(() => {});
        edit(plan.prompt);
        toast.success("Rewound. The prompt is back in the composer.", { id });
      },
      (error: Error) => toast.error(error.message, { id }),
    );
  };
  return (
    <ConfirmDialog
      open={plan !== null}
      title="Rewind to before this prompt?"
      body={
        changed > 0
          ? `${files(changed)} changed since then. Claude restores ${changed === 1 ? "it" : "them"} from its checkpoints, and forgets everything after the prompt.`
          : "Claude forgets everything after the prompt. No files changed since then."
      }
      confirmLabel={changed > 0 ? "Code and chat" : "Rewind"}
      secondaryLabel={changed > 0 ? "Chat only" : undefined}
      onSecondary={() => run(false)}
      onConfirm={() => run(changed > 0)}
      onCancel={onClose}
    />
  );
}

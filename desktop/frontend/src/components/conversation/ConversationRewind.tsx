import { rewindCount, rewindText } from "../../conversation/rewind";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import type { RewindAsk } from "./useRewind";

// Asks before going back to before a prompt, saying what that undoes, and
// whether the files Claude changed since go back too.
export function ConversationRewind({ ask }: { ask: RewindAsk | null }) {
  const changed = ask ? rewindCount(ask.plan) : 0;
  return (
    <ConfirmDialog
      open={ask !== null}
      title={ask?.resend ? "Rewind and resend this prompt?" : "Rewind to before this prompt?"}
      body={ask ? rewindText(ask.plan) : ""}
      variant={ask?.plan.files?.whole ? "destructive" : "default"}
      confirmLabel={changed > 0 ? "Code and chat" : "Rewind"}
      secondaryLabel={changed > 0 ? "Chat only" : undefined}
      onSecondary={() => ask?.answer(false)}
      onConfirm={() => ask?.answer(changed > 0)}
      onCancel={() => ask?.answer(null)}
    />
  );
}

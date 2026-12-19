import { ExternalLink, GitPullRequest } from "lucide-react";
import { useEffect, useState } from "react";
import { DeleteSupportCopy, SupportCopySize } from "../../../bridge/commands";
import { BrowserOpenURL } from "../../../bridge/runtime";
import { toast } from "../../notifications/toast";
import { useAppStore } from "../../store/app";
import { useSupportChat, type LiveSupportChat, type SupportPull } from "../../support/supportChatStore";
import { formatBytes } from "../../syncApi";
import { messageOf } from "../../undoTurn/undoTurn";
import { plural } from "../../projectArchive";
import { BTN_SECONDARY } from "../ui/buttons";
import { ConfirmDialog } from "../ui/ConfirmDialog";

type CopySize = { bytes: number; daysLeft: number };

const LINK = "text-[var(--text-secondary)] underline-offset-2 transition-colors hover:text-[var(--text-primary)] hover:underline";

// The chat's close once its pull request is open: where the pull request is,
// whether support helped, and the chat's copy of lpm, which can go now rather
// than when lpm sweeps it. `onEnd` ends the chat, resolving once its agent has
// stopped.
export function SupportFinish({
  chat,
  pull,
  agent,
  onEnd,
}: {
  chat: LiveSupportChat;
  pull: SupportPull;
  agent: string;
  onEnd: () => Promise<void>;
}) {
  const openFeedbackWith = useAppStore((s) => s.openFeedbackWith);
  const [copy, setCopy] = useState<CopySize | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    let gone = false;
    SupportCopySize(chat.id).then(
      (size: CopySize | null) => !gone && setCopy(size),
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [chat.id]);

  const answer = (helped: boolean) => useSupportChat.getState().update(chat.id, { helped });
  const notHelped = () => {
    answer(false);
    openFeedbackWith(chat.report);
  };
  const remove = () => {
    setConfirming(false);
    onEnd()
      .then(() => DeleteSupportCopy(chat.id))
      .then(
      () => toast.success("Deleted this chat's copy of lpm"),
      (err) => toast.error(messageOf(err)),
    );
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[var(--accent-green)]/40 bg-[var(--accent-green)]/[0.06] px-4 py-3">
      <div className="flex items-center gap-3">
        <GitPullRequest size={18} className="shrink-0 text-[var(--accent-green-text)]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-[var(--text-primary)]">Pull request #{pull.number} sent</div>
          <div className="truncate text-xs text-[var(--text-muted)]">{pull.title}</div>
        </div>
        <button type="button" onClick={() => BrowserOpenURL(pull.url)} className={`${BTN_SECONDARY} flex items-center gap-1.5`}>
          Open on GitHub
          <ExternalLink size={12} aria-hidden="true" />
        </button>
      </div>
      <div className="flex items-center gap-3 border-t border-[var(--border)] pt-3 text-xs text-[var(--text-secondary)]">
        {chat.helped === undefined ? (
          <>
            <span>Did support help?</span>
            <button type="button" onClick={() => answer(true)} className={BTN_SECONDARY}>
              Yes
            </button>
            <button type="button" onClick={notHelped} className={BTN_SECONDARY}>
              Not really
            </button>
          </>
        ) : (
          <span>{chat.helped ? "Glad it helped. Thanks for the report." : "Thanks. Tell the team what didn't work in the form."}</span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
        {copy && (
          <span>
            This chat's copy of lpm takes {formatBytes(copy.bytes)}. It's deleted in {plural(copy.daysLeft, "day")}.
          </span>
        )}
        <button type="button" onClick={() => setConfirming(true)} className={LINK}>
          Delete it now
        </button>
        <button type="button" onClick={() => void onEnd()} className={LINK}>
          New chat
        </button>
      </div>
      <ConfirmDialog
        open={confirming}
        title="Delete this chat's copy of lpm?"
        body={`${agent} stops and this chat ends. The pull request stays on GitHub.`}
        confirmLabel="Delete"
        variant="destructive"
        onCancel={() => setConfirming(false)}
        onConfirm={remove}
      />
    </div>
  );
}

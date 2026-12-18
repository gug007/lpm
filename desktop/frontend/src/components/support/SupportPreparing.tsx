import { LoaderCircle, TriangleAlert } from "lucide-react";
import { phaseInfo } from "../../clone/cloneProgress";
import { useCloneProgress } from "../../clone/useCloneProgress";
import { supportCloneId, type SupportChat } from "../../support/supportChatStore";
import { BTN_SECONDARY } from "../ui/buttons";
import { SupportMatch } from "./SupportMatch";

function progressLine(chat: SupportChat, progress: ReturnType<typeof useCloneProgress>): string {
  if (chat.phase === "searching") return "Looking for the same report on lpm's GitHub…";
  if (chat.phase === "starting") return "Starting the agent in its copy…";
  if (!progress) return "Getting lpm's source…";
  const step = phaseInfo(progress.phase).title;
  const parts = [progress.percent !== null ? `${step} ${progress.percent}%` : step];
  if (progress.size) parts.push(progress.size);
  if (progress.speed) parts.push(progress.speed);
  return parts.join(" · ");
}

// While the chat looks for the same report on GitHub, gets its own copy of
// lpm's source and starts the agent in it, or why it couldn't, with the user's
// words kept above so nothing is lost.
export function SupportPreparing({
  chat,
  agent,
  onRetry,
  onOpenIssue,
  onJoin,
  onKeepGoing,
}: {
  chat: SupportChat;
  agent: string;
  onRetry: () => void;
  onOpenIssue: () => void;
  onJoin: () => void;
  onKeepGoing: () => void;
}) {
  const progress = useCloneProgress(chat.phase === "preparing" ? supportCloneId(chat.id) : null);
  const failed = chat.phase === "failed";
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6">
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
        <div className="self-end whitespace-pre-wrap rounded-2xl rounded-br-md bg-[var(--bg-hover)] px-4 py-2.5 text-[13.5px] leading-[1.55] text-[var(--text-primary)]">
          {chat.report}
        </div>
        {chat.phase === "matched" && chat.match ? (
          <SupportMatch report={chat.match} seconds={chat.searchSeconds} onJoin={onJoin} onKeepGoing={onKeepGoing} />
        ) : failed ? (
          <div className="flex flex-col gap-3 rounded-xl border border-[var(--border)] px-4 py-3">
            <div className="flex items-start gap-2.5 text-[13px] text-[var(--text-primary)]">
              <TriangleAlert size={15} className="mt-0.5 shrink-0 text-[var(--accent-red-text)]" aria-hidden="true" />
              <span className="min-w-0 break-words">{chat.error || "Support couldn't start."}</span>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={onRetry} className={BTN_SECONDARY}>
                Try again
              </button>
              <button type="button" onClick={onOpenIssue} className={BTN_SECONDARY}>
                Open an issue instead
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2.5 text-[13px] text-[var(--text-muted)]">
            <LoaderCircle size={15} className="mt-0.5 shrink-0 animate-spin" aria-hidden="true" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-[var(--text-secondary)]">{progressLine(chat, progress)}</span>
              <span className="text-xs">
                {agent} works in a fresh copy of lpm's source, made just for this chat. Nothing in your projects changes.
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

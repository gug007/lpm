import { useMemo } from "react";
import { AlertCircle, Clock3, Loader2, Pencil, RotateCw, SquareTerminal, X } from "lucide-react";
import { providerMeta } from "../../agentStatus";
import { picturesOf, promptToEdit, type PendingPrompt } from "../../conversation/pending";
import { useConversationScope } from "./conversationScope";
import { ConversationPendingPicture } from "./ConversationPendingPicture";
import { ConversationPromptBubble } from "./ConversationPromptBubble";

const ACTION =
  "flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";

// A prompt sent from here that the conversation doesn't hold yet: on its way,
// typed into the turn under way for the agent to take at its next step, or,
// when it never showed up, a failure that can go again. A command that opened a
// panel waits on the reader, in the terminal, and a shell command runs there.
export function ConversationPendingPrompt({
  prompt,
  onDismiss,
  onTakeBack,
  takingBack,
  onShowTerminal,
}: {
  prompt: PendingPrompt;
  onDismiss: (id: string) => void;
  /** Takes it out of the agent's queue and back to the message box; absent for an agent that can't. */
  onTakeBack?: (id: string) => void;
  takingBack?: boolean;
  onShowTerminal: () => void;
}) {
  const { send, edit, session } = useConversationScope();
  const pictures = useMemo(() => picturesOf(prompt), [prompt]);
  const status = prompt.failed ? (
    <div role="alert" className="flex flex-wrap items-center justify-end gap-x-1 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
      <span className="mr-1 flex items-center gap-1 text-[var(--accent-red-text)]">
        <AlertCircle size={12} aria-hidden="true" />
        Didn't reach the agent
      </span>
      <button
        type="button"
        className={`${ACTION} text-[var(--text-secondary)]`}
        onClick={() => {
          if (send(prompt.parts ?? prompt.text)) onDismiss(prompt.id);
        }}
      >
        <RotateCw size={11} aria-hidden="true" />
        Retry
      </button>
      <button
        type="button"
        className={ACTION}
        onClick={() => {
          const { text, images } = promptToEdit(prompt);
          edit(text, images);
          onDismiss(prompt.id);
        }}
      >
        <Pencil size={11} aria-hidden="true" />
        Edit
      </button>
      <button type="button" className={ACTION} onClick={() => onDismiss(prompt.id)}>
        <X size={11} aria-hidden="true" />
        Dismiss
      </button>
    </div>
  ) : prompt.panel ? (
    <span role="status" className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
      <SquareTerminal size={11} aria-hidden="true" />
      Open in the terminal
      <button type="button" className={`${ACTION} text-[var(--text-secondary)]`} onClick={onShowTerminal}>
        Show terminal
      </button>
    </span>
  ) : prompt.shell ? (
    <span role="status" className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
      <Loader2 size={11} aria-hidden="true" className="animate-spin" />
      Running in the terminal
      <button type="button" className={`${ACTION} text-[var(--text-secondary)]`} onClick={onShowTerminal}>
        Show terminal
      </button>
      <button type="button" className={ACTION} onClick={() => onDismiss(prompt.id)}>
        Dismiss
      </button>
    </span>
  ) : (
    <span role="status" className="flex items-center gap-1 pr-1.5 text-[11px] text-[var(--text-muted)]">
      {prompt.queued ? (
        <>
          <Clock3 size={11} aria-hidden="true" />
          Sent · {providerMeta(session.provider).short} reads it at its next step
          {onTakeBack && (
            <button
              type="button"
              className={`${ACTION} -my-0.5 -mr-1.5 ml-0.5 text-[var(--text-secondary)] disabled:pointer-events-none disabled:opacity-60`}
              disabled={takingBack}
              onClick={() => onTakeBack(prompt.id)}
            >
              <Pencil size={11} aria-hidden="true" />
              Edit
            </button>
          )}
        </>
      ) : (
        <>
          <Loader2 size={11} aria-hidden="true" className="animate-spin" />
          Sending…
        </>
      )}
    </span>
  );
  return (
    <div className="flex flex-col items-end gap-1 pl-[18%]">
      <ConversationPromptBubble
        id={prompt.id}
        text={prompt.text}
        failed={prompt.failed}
        images={
          pictures.length > 0 && (
            <div className="-mx-1.5 mb-1.5 mt-0.5 flex flex-wrap justify-end gap-1.5">
              {pictures.map((path, i) => (
                <ConversationPendingPicture key={i} path={path} />
              ))}
            </div>
          )
        }
      />
      {status}
    </div>
  );
}

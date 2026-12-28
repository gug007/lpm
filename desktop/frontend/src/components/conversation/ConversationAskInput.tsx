import { useState } from "react";
import type { AgentDialogOption } from "../../agentDialog";
import { ANSWER_TOO_LONG, tooLong } from "../../answerLength";
import { askDraft, keepAskDraft } from "../../askDrafts";
import { isImeComposing } from "../../imeComposing";
import { askAnswerPlaceholder, askAnswerWhat } from "../../store/askAnswer";
import { ConversationAskAlert } from "./ConversationAskAlert";

const FIELD =
  "h-8 w-full min-w-0 rounded-[8px] bg-[color-mix(in_srgb,var(--text-primary)_5%,transparent)] px-2.5 text-[13px] text-[var(--text-primary)] outline-none shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-amber)_45%,transparent)] placeholder:text-[var(--text-muted)]";
const BUTTON = "h-7 rounded-md px-2.5 text-xs font-medium transition-colors disabled:opacity-45";
const MAIN = `${BUTTON} bg-[color-mix(in_srgb,var(--accent-amber)_20%,transparent)] text-[var(--accent-amber-text)] enabled:hover:bg-[color-mix(in_srgb,var(--accent-amber)_30%,transparent)]`;
const OTHER = `${BUTTON} bg-[color-mix(in_srgb,var(--text-primary)_7%,transparent)] text-[var(--text-primary)] enabled:hover:bg-[color-mix(in_srgb,var(--text-primary)_12%,transparent)]`;
const QUIET = `${BUTTON} text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]`;

// An answer written in the card, for a text box the agent's dialog has: a
// question's own answer, or what a plan should change, which can also go with
// a yes. ↵ sends it, Esc closes the field. In a pick-many question the text
// ticks its box, and Submit still sends the answers.
export function ConversationAskInput({
  agent,
  option,
  draftKey,
  onSend,
  onClose,
}: {
  agent: string;
  option: AgentDialogOption;
  /** What's typed is kept under it, until it's sent or put away. */
  draftKey?: string;
  onSend: (text: string, approve: boolean) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(() => (draftKey && askDraft(draftKey)) || (option.text ?? ""));
  const keep = (draft: string) => draftKey && keepAskDraft(draftKey, draft);
  const plan = !!option.approves;
  const ticks = option.checked !== undefined;
  const long = tooLong(text);
  const ready = !long && (text.trim() !== "" || (ticks && !!option.text));
  const send = (approve: boolean) => {
    if (!ready) return;
    keep("");
    onSend(text, approve);
  };
  const close = () => {
    keep("");
    onClose();
  };
  return (
    <div className="flex flex-col gap-1.5">
      <input
        autoFocus
        aria-label={askAnswerWhat(option)}
        aria-invalid={long || undefined}
        value={text}
        placeholder={askAnswerPlaceholder(agent, option).replace(/…$/, "")}
        onChange={(e) => {
          setText(e.target.value);
          keep(e.target.value);
        }}
        onKeyDown={(e) => {
          if (isImeComposing(e)) return;
          if (e.key === "Enter") {
            e.preventDefault();
            send(false);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            close();
          }
        }}
        className={FIELD}
      />
      {long && <ConversationAskAlert text={ANSWER_TOO_LONG} />}
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" disabled={!ready} onClick={() => send(false)} className={MAIN}>
          {ticks ? "Add" : "Send"}
        </button>
        {plan && (
          <button type="button" disabled={!ready} onClick={() => send(true)} className={OTHER}>
            Approve with this feedback
          </button>
        )}
        <button type="button" onClick={close} className={QUIET}>
          Cancel
        </button>
      </div>
    </div>
  );
}

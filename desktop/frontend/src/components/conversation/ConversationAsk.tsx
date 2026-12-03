import { useEffect, useState } from "react";
import { answerAgentDialog, useAgentDialog } from "../../agentDialogScreen";
import { toggles, type AgentDialogOption } from "../../agentDialog";
import type { ToolItem } from "../../conversation/types";
import { toast } from "../../notifications/toast";
import { focusComposer } from "../../store/composerDrafts";
import { ConversationAskHeader } from "./ConversationAskHeader";
import { ConversationAskOption } from "./ConversationAskOption";
import { ConversationAskStep } from "./ConversationAskStep";

// A plain surface, so the question and its answers read; the amber is left to
// the ring, the header and the answer ↵ would pick.
const ASK_CARD =
  "bg-[color-mix(in_srgb,var(--text-primary)_4%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-amber)_32%,transparent),0_8px_24px_rgba(0,0,0,0.14)]";

// A refusal the agent waits to hear more about.
const SAYS_NO = /^no\b/i;

// The question the agent asks on its screen, answered here in a click, as a
// keypress in the terminal would; in a pick-many question a click ticks a box,
// and Submit moves on. Without one to read, a pointer to the terminal.
// `step` is the call it waits on, shown whole so approving it is approving what
// it does; saying no moves to the message box, for what to do instead.
export function ConversationAsk({
  terminalId,
  agent,
  since,
  step,
  onShowTerminal,
}: {
  terminalId: string;
  agent: string;
  /** When the agent began waiting, for how long it has. */
  since: number | null;
  step?: ToolItem;
  onShowTerminal: () => void;
}) {
  const dialog = useAgentDialog(terminalId);
  const [sent, setSent] = useState(false);
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    if (!dialog) return;
    setSent(false);
    setChanged(false);
  }, [dialog]);

  if (sent) return <p className="text-xs text-[var(--text-muted)]">Sent</p>;
  const header = (
    <ConversationAskHeader agent={agent} asking={!!dialog} since={since} onShowTerminal={onShowTerminal} />
  );
  if (!dialog) return header;

  const pick = (option: AgentDialogOption) => {
    answerAgentDialog(terminalId, dialog, option)
      .then((result) => {
        if (result === "changed") return setChanged(true);
        if (toggles(option)) return;
        setSent(true);
        if (option.typed) onShowTerminal();
        else if (SAYS_NO.test(option.label)) focusComposer(terminalId);
      })
      .catch((err) => toast.error(`Couldn't answer: ${String(err)}`));
  };

  const listed = dialog.options.some((option) => option.description);
  return (
    <section aria-label={`${agent}'s question`} className={`flex flex-col gap-2.5 rounded-[14px] p-3.5 ${ASK_CARD}`}>
      {header}
      <ConversationAskStep agent={agent} step={step} dialog={dialog} />
      <div className={listed ? "flex flex-col gap-1.5" : "flex flex-wrap gap-1.5"}>
        {dialog.options.map((option) => (
          <ConversationAskOption key={option.key} option={option} listed={listed} onPick={pick} />
        ))}
      </div>
      {dialog.submit && (
        <div className="flex">
          <ConversationAskOption option={dialog.submit} listed={false} onPick={pick} />
        </div>
      )}
      {changed && (
        <p className="text-xs text-[var(--accent-red-text)]">The question changed on screen. Look again.</p>
      )}
    </section>
  );
}

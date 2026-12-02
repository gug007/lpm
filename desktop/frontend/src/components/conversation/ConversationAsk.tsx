import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { answerAgentDialog, useAgentDialog } from "../../agentDialogScreen";
import type { AgentDialogOption } from "../../agentDialog";
import { toast } from "../../notifications/toast";
import { LINK_BUTTON } from "./conversationScope";

const ASK_CARD =
  "bg-[color-mix(in_srgb,var(--accent-amber)_8%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-amber)_38%,transparent)]";

// The question the agent asks on its screen, answered here in a click, as a
// keypress in the terminal would. Without one to read, a pointer to the terminal.
export function ConversationAsk({ terminalId, onShowTerminal }: { terminalId: string; onShowTerminal: () => void }) {
  const dialog = useAgentDialog(terminalId);
  const [sent, setSent] = useState(false);
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    if (!dialog) return;
    setSent(false);
    setChanged(false);
  }, [dialog]);

  if (sent) return <p className="text-xs text-[var(--text-muted)]">Sent</p>;
  if (!dialog) {
    return (
      <div className="flex items-center gap-2 text-[13px]">
        <BellRing size={14} aria-hidden="true" className="sidebar-waiting" />
        <span className="sidebar-waiting font-semibold">Needs you</span>
        <button
          type="button"
          onClick={onShowTerminal}
          className={`ml-1 ${LINK_BUTTON}`}
        >
          Show terminal
        </button>
      </div>
    );
  }

  const pick = (option: AgentDialogOption) => {
    answerAgentDialog(terminalId, dialog, option)
      .then((result) => {
        if (result === "changed") return setChanged(true);
        setSent(true);
        if (option.typed) onShowTerminal();
      })
      .catch((err) => toast.error(`Couldn't answer: ${String(err)}`));
  };

  return (
    <div className={`flex flex-col gap-1 rounded-xl p-3 ${ASK_CARD}`}>
      {dialog.question && (
        <p className="mb-1 text-sm font-semibold text-[var(--text-primary)]">{dialog.question}</p>
      )}
      {dialog.details.length > 0 && (
        <pre className="mb-1 line-clamp-3 select-text whitespace-pre-wrap break-words font-mono text-xs text-[var(--text-secondary)]">
          {dialog.details.join("\n")}
        </pre>
      )}
      {dialog.options.map((option) => (
        <button
          key={option.key}
          type="button"
          onClick={() => pick(option)}
          className={`flex min-h-8 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-[var(--text-primary)] hover:bg-[color-mix(in_srgb,var(--text-primary)_7%,transparent)] ${
            option.selected ? "bg-[color-mix(in_srgb,var(--text-primary)_5%,transparent)]" : ""
          }`}
        >
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--accent-amber)_20%,transparent)] text-xs font-bold text-[var(--accent-amber-text)]">
            {option.key}
          </span>
          <span className="min-w-0">
            {option.label}
            {option.description && <span className="text-[var(--text-muted)]"> · {option.description}</span>}
          </span>
        </button>
      ))}
      {changed && (
        <p className="pl-1 text-xs text-[var(--accent-red-text)]">The question changed on screen. Look again.</p>
      )}
    </div>
  );
}

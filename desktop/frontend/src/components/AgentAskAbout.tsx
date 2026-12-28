import type { AgentDialog } from "../agentDialog";
import { dialogAbout } from "../agentDialogAbout";

/** What a question is about, such as the command it asks to run, under why it's asked. */
export function AgentAskAbout({ dialog, height }: { dialog: AgentDialog; height: "max-h-40" | "max-h-60" }) {
  const { why, what } = dialogAbout(dialog);
  if (what.length === 0) return null;
  return (
    <div
      className={`${height} overflow-y-auto whitespace-pre-wrap font-mono text-[10.5px] leading-snug text-[var(--text-primary)] [overflow-wrap:anywhere]`}
    >
      {why.length > 0 && <div className="mb-1 text-[var(--text-secondary)]">{why.join("\n")}</div>}
      <div>{what.join("\n")}</div>
    </div>
  );
}

import type { AgentDialog } from "../agentDialog";
import { dialogAbout } from "../agentDialogAbout";
import { CommandText } from "./CommandText";

/** What a question is about, such as the command it asks to run, under why it's asked. */
export function AgentAskAbout({
  dialog,
  command,
  height,
}: {
  dialog: AgentDialog;
  /** The command in it that it asks to run. */
  command?: string;
  height: "max-h-40" | "max-h-60";
}) {
  const { why, what } = dialogAbout(dialog);
  if (what.length === 0) return null;
  const text = what.join("\n");
  const at = command ? text.indexOf(command) : -1;
  return (
    <div
      className={`${height} overflow-y-auto whitespace-pre-wrap font-mono text-[10.5px] leading-snug text-[var(--text-primary)] [overflow-wrap:anywhere]`}
    >
      {why.length > 0 && <div className="mb-1 text-[var(--text-secondary)]">{why.join("\n")}</div>}
      {command && at >= 0 ? (
        <div>
          {text.slice(0, at)}
          <CommandText text={command} />
          {text.slice(at + command.length)}
        </div>
      ) : (
        <div>{text}</div>
      )}
    </div>
  );
}

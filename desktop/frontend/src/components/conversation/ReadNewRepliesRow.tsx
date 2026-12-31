import { providerMeta, type StatusProvider } from "../../agentStatus";
import { terminalTarget } from "../../store/terminalTargets";
import { setAutoRead, useAutoReadTabs } from "../../tts/autoReadTabs";
import { Toggle } from "../ui/Toggle";

const LABEL = "Read new replies too";

// Whether this tab's answers are read as they come, without a click on each.
// Absent for a chat that isn't a project tab's, which nothing keeps it for.
export function ReadNewRepliesRow({ terminalId }: { terminalId: string }) {
  const target = terminalTarget(terminalId);
  const on = useAutoReadTabs((s) => target !== null && s.tabs.includes(target.historyKey));
  if (!target?.chat) return null;
  const agent = providerMeta(target.chat.provider as StatusProvider).short;
  return (
    <span className="mt-[3px] flex h-11 items-center justify-between gap-2 pl-2 pr-1.5">
      <span className="flex min-w-0 flex-col gap-px">
        <span className="text-[12.5px] font-medium text-[var(--text-primary)]">{LABEL}</span>
        <span className="truncate text-[11px] text-[var(--text-muted)]">In this tab, when {agent} is done</span>
      </span>
      <Toggle enabled={on} onChange={(next) => setAutoRead(target.historyKey, next)} aria-label={LABEL} />
    </span>
  );
}

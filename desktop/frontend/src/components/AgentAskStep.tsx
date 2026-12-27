import { questionStep, type AgentDialogTab } from "../agentDialogForm";

/** Over one of several questions an agent asks at once: which of them it is,
 *  and the short name the agent gave it. */
export function AgentAskStep({ tabs }: { tabs: AgentDialogTab[] | undefined }) {
  const step = questionStep(tabs);
  if (!step) return null;
  return (
    <div className="-mb-0.5 flex min-w-0 gap-1.5 text-[10.5px] leading-[1.3]">
      <span className="shrink-0 font-medium text-[var(--accent-amber-text)]">
        Question {step.number} of {step.total}
      </span>
      <span title={step.name} className="min-w-0 truncate text-[var(--text-muted)]">
        {step.name}
      </span>
    </div>
  );
}

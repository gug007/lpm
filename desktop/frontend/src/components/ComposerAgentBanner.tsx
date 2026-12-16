import { ArrowLeft, AtSign } from "lucide-react";
import type { OpenAgent } from "../store/agentTray";

// Over the message box while an agent's own chat shows: who a message goes to.
// One at work gets it through Claude; one that's back, or that another agent
// sent off, can't take one, so it goes to `main`, the tab's own agent.
export function ComposerAgentBanner({
  agent,
  main,
  forwards,
  onBack,
}: {
  agent: OpenAgent;
  main: string;
  forwards: boolean;
  onBack: () => void;
}) {
  const goes = agent.working ? ` · your message goes to ${main}` : ` is back · your message goes to ${main}`;
  return (
    <div className="mb-1.5 flex items-center gap-2 rounded-lg bg-[color-mix(in_srgb,var(--composer-fg)_6%,transparent)] py-1 pl-2.5 pr-1 text-xs">
      <AtSign size={13} aria-hidden="true" className="shrink-0 text-[var(--composer-fg-secondary)]" />
      <span className="min-w-0 flex-1 truncate text-[var(--composer-fg-secondary)]">
        <span className="font-medium text-[var(--composer-fg)]">{agent.name}</span>
        {forwards ? ` · ${main} passes your message on` : goes}
      </span>
      <button
        type="button"
        aria-label="Back to main"
        title="Back to main (Esc)"
        onClick={onBack}
        className="flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-[11px] text-[var(--composer-fg-muted)] transition-colors hover:bg-[var(--composer-hover-bg)] hover:text-[var(--composer-fg)]"
      >
        <ArrowLeft size={12} aria-hidden="true" />
        main
      </button>
    </div>
  );
}

import type { TalkStep } from "../../talk/plan";

// Under an action's name, what approving it does: the command it runs, on one
// line with the whole of it on hover, or that it opens a page.
export function TalkStepCommand({ step }: { step: TalkStep }) {
  if (step.page) return <p className="-mt-1 text-[11px] leading-4 text-[var(--text-muted)]">Opens a page</p>;
  const cmd = step.cmd?.trim();
  if (!cmd) return null;
  return (
    <code title={cmd} className="-mt-1 block truncate font-mono text-[11px] leading-4 text-[var(--text-muted)]">
      {cmd}
    </code>
  );
}

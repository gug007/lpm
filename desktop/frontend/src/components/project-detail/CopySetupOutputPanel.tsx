import { useCopySetupOutput } from "../../hooks/useCopySetupOutput";
import { WorkSharingOutputText } from "../WorkSharingOutputText";

// What a copy's setup prints, under the bar that says it runs.
export function CopySetupOutputPanel({ projectName, visible }: { projectName: string; visible: boolean }) {
  const output = useCopySetupOutput(projectName, visible);
  return (
    <div className="mt-1 flex h-48 flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--terminal-bg)]">
      {output && <WorkSharingOutputText text={output} label="What the setup printed" />}
    </div>
  );
}

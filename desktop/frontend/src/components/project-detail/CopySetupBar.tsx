import { useState } from "react";
import { StopCopySetup } from "../../../bridge/commands";
import { useSecondsClock } from "../../hooks/useSecondsClock";
import { toast } from "../../notifications/toast";
import { useAppStore } from "../../store/app";
import type { ProjectInfo } from "../../types";
import { formatElapsed } from "../backgroundRunToastText";
import { BarButton } from "../BarButton";
import { ProjectBar } from "../ProjectBar";
import { CopySetupOutputPanel } from "./CopySetupOutputPanel";
import { SpinnerIcon } from "./icons";

interface CopySetupBarProps {
  projectName: string;
  setup: NonNullable<ProjectInfo["setup"]>;
  visible: boolean;
}

/** Above a copy whose install or setup script still runs: what that is, for how
 *  long, and what starts after it. */
export function CopySetupBar({ projectName, setup, visible }: CopySetupBarProps) {
  const [open, setOpen] = useState(false);
  const [stopping, setStopping] = useState(false);
  const now = useSecondsClock(!visible);
  const starts = useAppStore((s) => s.pendingDuplicates.find((p) => p.name === projectName)?.starts);

  const stop = () => {
    setStopping(true);
    StopCopySetup(projectName).catch((err: unknown) => {
      setStopping(false);
      toast.error(`Couldn't stop the setup: ${err}`);
    });
  };

  return (
    <div>
      <ProjectBar>
        <span role="status" aria-label="Setting up this copy" className="flex shrink-0 text-[var(--accent-cyan)]">
          <SpinnerIcon />
        </span>
        <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]">
          Setting up this copy:{" "}
          <span className="font-mono" title={setup.command}>
            {setup.command}
          </span>{" "}
          <span className="tabular-nums text-[var(--text-muted)]">
            · {formatElapsed(now - setup.startedAt)}
            {starts && ` · ${starts}`}
          </span>
        </span>
        <BarButton aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? "Hide output" : "Show output"}
        </BarButton>
        <BarButton disabled={stopping} title="The copy stays as it is now" onClick={stop}>
          {stopping ? "Stopping…" : "Stop"}
        </BarButton>
      </ProjectBar>
      {open && <CopySetupOutputPanel projectName={projectName} visible={visible} />}
    </div>
  );
}

import { startWaits } from "../../copySetup";
import { HEADER_RUN_VERB, headerRunText, START_STOP_CHORD, type HeaderRun } from "../../headerRun";
import { chordLabel } from "../../keys";
import { startLabelProfile } from "../../projectStartProfile";
import type { ProjectInfo } from "../../types";
import { RefreshIcon } from "../icons";
import { Kbd } from "../ui/Kbd";
import { Tooltip } from "../ui/Tooltip";

interface StartStopButtonProps {
  project: ProjectInfo;
  run: HeaderRun;
  disabled: boolean;
  menuOpen: boolean;
  hoverClassName: string;
  onClick: () => void;
}

const WAITS = {
  setup: "Start once this copy is set up",
  folder: "Start once its folder is found",
};

// The header's main button. Hovering it names what starts or stops.
export function StartStopButton({ project, run, disabled, menuOpen, hoverClassName, onClick }: StartStopButtonProps) {
  const waits = startWaits(project);
  const startsProfile = run.kind === "start" ? startLabelProfile(project) : "";
  return (
    <Tooltip
      side="bottom"
      align="end"
      delay={300}
      disabled={menuOpen}
      triggerClassName="inline-flex items-stretch"
      content={
        waits ? (
          WAITS[waits]
        ) : (
          <span className="flex items-center gap-2">
            <span className="max-w-[320px] truncate">{headerRunText(run)}</span>
            <Kbd>{chordLabel(START_STOP_CHORD)}</Kbd>
          </span>
        )
      }
    >
      <button
        onClick={onClick}
        disabled={disabled}
        className={`flex items-center rounded-l-lg px-3.5 text-xs font-medium transition-all duration-100 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 ${hoverClassName}`}
      >
        {run.kind === "restart" && (
          <span className="mr-1.5 flex">
            <RefreshIcon />
          </span>
        )}
        {HEADER_RUN_VERB[run.kind]}
        {startsProfile && <span className="ml-1 max-w-[9rem] truncate opacity-70">{startsProfile}</span>}
      </button>
    </Tooltip>
  );
}

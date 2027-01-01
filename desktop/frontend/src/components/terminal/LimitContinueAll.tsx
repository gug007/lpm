import { useSameLimitTabs, type StoppedTab } from "../../hooks/useSameLimitTabs";
import type { LimitStop } from "../../claudeLimitStop";
import { continueAllAtReset } from "../../sendLater/limitContinue";
import { useAppStore } from "../../store/app";
import type { TerminalTargetInfo } from "../../store/terminalTargets";
import { tabHomeName } from "../ProjectNameDisplay";
import { Tooltip } from "../ui/Tooltip";
import { LIMIT_BUTTON } from "./limitButton";

interface LimitContinueAllProps {
  projectName: string;
  target: TerminalTargetInfo;
  stop: LimitStop;
  visible: boolean;
  className?: string;
}

/** Continues every open tab the same limit stopped, this one included. Nothing
 *  while it stopped no other. */
export function LimitContinueAll({ projectName, target, stop, visible, className = LIMIT_BUTTON }: LimitContinueAllProps) {
  const projects = useAppStore((s) => s.projects);
  const others = useSameLimitTabs(projectName, target.id, stop, visible);
  if (others.length === 0) return null;
  const tabs: StoppedTab[] = [{ projectName, target, stop }, ...others];
  const list = (
    <span className="flex flex-col gap-1">
      {tabs.map((tab) => (
        <span key={tab.target.id} className="flex justify-between gap-4">
          <span>{tab.target.label}</span>
          <span className="text-[var(--text-muted)]">{tabHomeName(tab.projectName, projects)}</span>
        </span>
      ))}
    </span>
  );
  return (
    <Tooltip content={list}>
      <button type="button" onClick={() => void continueAllAtReset(tabs)} className={className}>
        All {tabs.length} agents
      </button>
    </Tooltip>
  );
}

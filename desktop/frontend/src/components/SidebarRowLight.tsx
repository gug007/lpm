import type { SidebarAgentRow } from "../sidebarAgents";
import { useUnlistedSound } from "../store/tabSound";
import type { ProjectInfo } from "../types";
import { ProjectStatusLight } from "./ProjectStatusLight";
import { SidebarReadingDot } from "./SidebarReadingDot";

const NO_COPIES: ProjectInfo[] = [];

interface SidebarRowLightProps {
  project: ProjectInfo;
  /** The copies folded away under the row. */
  folded?: ProjectInfo[];
  /** The tabs listed under it, which show their own sound. */
  listed: SidebarAgentRow[];
}

/** A project row's light, or the bars while a sound plays in a tab that isn't
 *  listed under it: a video open in Files, or a chat that's folded away. */
export function SidebarRowLight({ project, folded = NO_COPIES, listed }: SidebarRowLightProps) {
  const sound = useUnlistedSound(
    [project.name, ...folded.map((p) => p.name)],
    listed.map((r) => r.terminalId),
  );
  return sound ? <SidebarReadingDot terminalId={sound} /> : <ProjectStatusLight project={project} />;
}

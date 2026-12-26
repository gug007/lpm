import type { SidebarAgentRow } from "../sidebarAgents";
import { useProjectVideos } from "../store/makingVideos";
import { SidebarVideoMark } from "./SidebarVideoMark";

interface SidebarRowVideosProps {
  projectName: string;
  /** The agents listed under the row, which show their own tabs' videos. */
  listed: readonly SidebarAgentRow[];
  className?: string;
}

/** On a project's row: its videos with no agent listed below to show them, as
 *  the agents are folded away or the tab is closed. */
export function SidebarRowVideos({ projectName, listed, className = "" }: SidebarRowVideosProps) {
  const videos = useProjectVideos(projectName).filter((v) => !listed.some((a) => a.terminalId === v.terminalId));
  if (videos.length === 0) return null;
  return (
    <span className={`flex shrink-0 ${className}`}>
      <SidebarVideoMark videos={videos} tagged />
    </span>
  );
}

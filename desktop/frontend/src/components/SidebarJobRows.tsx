import { useState } from "react";
import { StopJobRun } from "../../bridge/commands";
import { errorText } from "../errorText";
import type { JobAtWork } from "../jobsAtWork";
import { toast } from "../notifications/toast";
import { showAutomation } from "../showAutomation";
import { useJobsAtWork } from "../store/jobsAtWork";
import { SidebarJobLine } from "./SidebarJobLine";
import { SidebarJobMenu } from "./SidebarJobMenu";

interface SidebarJobRowsProps {
  projectName: string;
  /** The project as the sidebar names it. */
  label: string;
  /** Set when the project row above sits inside an expanded folder. */
  indented?: boolean;
}

function openRun({ jobId, project, run }: JobAtWork): void {
  showAutomation({ id: jobId, project, host: null, show: run });
}

function stopRun({ jobId, project }: JobAtWork): void {
  StopJobRun(project, jobId).catch((err: unknown) => toast.error(errorText(err)));
}

/** Who else changes files in a project: its automations at work right now, on
 *  lines under its agents'. */
export function SidebarJobRows({ projectName, label, indented }: SidebarJobRowsProps) {
  const jobs = useJobsAtWork(projectName);
  const [menu, setMenu] = useState<{ key: string; x: number; y: number } | null>(null);
  if (jobs.length === 0) return null;
  const inMenu = menu && jobs.find((job) => job.key === menu.key);
  return (
    <div className="mb-0.5 flex flex-col">
      {jobs.map((job) => (
        <SidebarJobLine
          key={job.key}
          job={job}
          where={label}
          lead={indented ? "pl-[25px]" : "pl-2.5"}
          onOpen={() => openRun(job)}
          onMenu={(at) => setMenu({ key: job.key, ...at })}
        />
      ))}
      {inMenu && (
        <SidebarJobMenu
          x={menu.x}
          y={menu.y}
          job={inMenu}
          onOpen={() => openRun(inMenu)}
          onStop={() => stopRun(inMenu)}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}

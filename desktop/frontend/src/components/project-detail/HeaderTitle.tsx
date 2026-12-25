import { type ReactNode, type RefObject, useRef } from "react";
import { SquareTerminal } from "lucide-react";
import type { LinkTrouble } from "../../peer/linkTrouble";
import { MachineBadge } from "./MachineBadge";
import { NAME_BADGE } from "./nameBadge";
import { SshBadge } from "./SshBadge";
import { staysWhole } from "./titleFit";
import { useTitleFit } from "./useTitleFit";

interface HeaderTitleProps {
  projectName: string;
  showProjectName: boolean;
  // The connected computer the project runs on, and what is wrong with its link.
  machineName?: string;
  machineSlug?: string;
  trouble: LinkTrouble | null;
  sshHost?: string;
  wslDistro?: string | null;
  badges?: ReactNode;
  dimmed: boolean;
  alignTop: boolean;
  // The header's buttons, which the title shares the row with.
  besideRef: RefObject<HTMLElement | null>;
}

// The project's name with its tags, giving things up in order (titleFit.ts)
// where the row is short. With the name hidden, only the computer's trouble shows.
export function HeaderTitle({
  projectName,
  showProjectName,
  machineName,
  machineSlug,
  trouble,
  sshHost,
  wslDistro,
  badges,
  dimmed,
  alignTop,
  besideRef,
}: HeaderTitleProps) {
  const titleRef = useRef<HTMLHeadingElement & HTMLDivElement>(null);
  useTitleFit(
    titleRef,
    besideRef,
    [projectName, showProjectName, machineName, trouble?.status.short, trouble?.status.wake, sshHost, wslDistro].join("\n"),
  );
  const machine = machineName && (
    <MachineBadge name={machineName} slug={machineSlug} trouble={trouble} onlyTrouble={!showProjectName} />
  );
  if (!showProjectName) {
    if (!machine) return null;
    return (
      <div
        ref={titleRef}
        data-title
        data-trouble={trouble ? "" : undefined}
        className={`group/title flex min-w-0 items-center gap-2 ${alignTop ? "h-8" : ""}`}
      >
        {machine}
      </div>
    );
  }
  return (
    <h1
      ref={titleRef}
      data-title
      data-trouble={trouble ? "" : undefined}
      className={`group/title flex min-w-0 items-center gap-2 text-xl font-semibold tracking-tight pr-2 transition-colors ${
        dimmed ? "text-[var(--text-muted)]" : ""
      } ${alignTop ? "leading-8" : ""}`}
    >
      <span
        data-project-name
        title={projectName}
        className={`shrink-0 truncate group-data-[any-name]/title:min-w-0 group-data-[any-name]/title:shrink ${
          staysWhole(projectName) ? "" : "group-data-[short-name]/title:min-w-[124px] group-data-[short-name]/title:shrink"
        }`}
      >
        {projectName}
      </span>
      {machine}
      {sshHost !== undefined && <SshBadge host={sshHost} />}
      {wslDistro && (
        <span className={NAME_BADGE}>
          <SquareTerminal size={11} />
          WSL · {wslDistro}
        </span>
      )}
      {badges}
    </h1>
  );
}

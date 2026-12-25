import { type MouseEvent, type ReactNode, type RefObject } from "react";
import type { PeerClient } from "../../peer/usePeerState";
import { linkTrouble } from "../../peer/linkTrouble";
import { HeaderTitle } from "./HeaderTitle";
import { COLLAPSED_HEADER_INSET } from "../collapsedInset";

interface HeaderProps {
  projectName: string;
  // The connected computer the project runs on; absent for a local project.
  machineName?: string;
  machinePeer?: PeerClient;
  // The server an SSH project runs on, by its config's name; absent for any other.
  sshHost?: string;
  // The WSL distro a Windows project runs in; absent for any other.
  wslDistro?: string | null;
  // More badges after the name's own, such as the way to the project's Gallery.
  badges?: ReactNode;
  showProjectName: boolean;
  sidebarCollapsed: boolean;
  rowRef: RefObject<HTMLDivElement | null>;
  innerRef: RefObject<HTMLDivElement | null>;
  actionsWrapped: boolean;
  actions: ReactNode;
  controls: ReactNode;
  trailing?: ReactNode;
  // A side-by-side column the user isn't working in.
  dimmed?: boolean;
  alignTop?: boolean;
  // Right-clicks on the row; the project view opens its row menu on empty space.
  onRowContextMenu?: (e: MouseEvent<HTMLDivElement>) => void;
}

export function Header({
  projectName,
  machineName,
  machinePeer,
  sshHost,
  wslDistro,
  badges,
  showProjectName,
  sidebarCollapsed,
  rowRef,
  innerRef,
  actionsWrapped,
  actions,
  controls,
  trailing,
  dimmed = false,
  alignTop = false,
  onRowContextMenu,
}: HeaderProps) {
  const indent = sidebarCollapsed ? COLLAPSED_HEADER_INSET : "";
  const align = alignTop ? "items-start" : "items-center";
  const trouble = machineName ? linkTrouble(machinePeer, machineName) : null;
  // Where the row is too short for both, the title gives way, not the buttons.
  const titleGivesWay = actionsWrapped || trouble !== null;
  return (
    <>
      <div
        ref={rowRef}
        onContextMenu={onRowContextMenu}
        className={`app-drag flex ${align} gap-4 -mx-3 py-1 transition-[padding] duration-200 ${indent}`}
      >
        <HeaderTitle
          projectName={projectName}
          showProjectName={showProjectName}
          machineName={machineName}
          machineSlug={machinePeer?.slug}
          trouble={trouble}
          sshHost={sshHost}
          wslDistro={wslDistro}
          badges={badges}
          dimmed={dimmed}
          alignTop={alignTop}
          besideRef={innerRef}
        />
        {/* Children keep their width so useOverflowWrap can see the overflow and wrap. */}
        <div
          ref={innerRef}
          className={`flex ${titleGivesWay ? "flex-[1_0_auto]" : "min-w-0 flex-1"} ${align} justify-end gap-2 [&>*]:shrink-0`}
        >
          {!actionsWrapped && actions}
          {controls}
          {trailing}
        </div>
      </div>
      {actionsWrapped && (
        <div
          onContextMenu={onRowContextMenu}
          className={`app-drag -mx-3 mt-2 pb-1 transition-[padding] duration-200 ${indent}`}
        >
          {actions}
        </div>
      )}
    </>
  );
}

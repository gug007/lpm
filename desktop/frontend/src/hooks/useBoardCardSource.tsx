import type { ReactNode, SyntheticEvent } from "react";
import type { CardNames, CardSource } from "../boardCardDetails";
import { projectNoteLine } from "../components/projectNoteLine";
import { SidebarOriginMark } from "../components/SidebarOriginMark";
import type { RowBuiltInNodes } from "../components/SidebarRowDetail";
import { SidebarRowLinks } from "../components/SidebarRowLinks";
import type { SidebarRowLayout } from "../sidebarRowLayout";
import type { ProjectInfo } from "../types";
import { useRowDataFor } from "./useRowDataOf";

// A press on a detail that does something of its own doesn't open the chat.
const quiet = (e: SyntheticEvent) => e.stopPropagation();

/** What one card's details read and draw: its project's row data, and the
 *  sidebar's own drawing of a status note, a pull from origin and the About's
 *  links, which work on a card as they do on a row. */
export function useBoardCardSource(
  project: ProjectInfo | undefined,
  names: CardNames,
  row: SidebarRowLayout,
): { src: CardSource; nodes: RowBuiltInNodes } {
  const data = useRowDataFor(project, row);
  const note: ReactNode | null = project ? projectNoteLine(project) : null;
  const origin = !!project && !project.isRemote && !project.configError;
  return {
    src: { ...names, data, flags: { alert: false, status: note !== null, origin } },
    nodes: {
      status: note,
      prOpens: true,
      origin: origin ? (
        <span className="contents" onClick={quiet}>
          <SidebarOriginMark root={project.root} />
        </span>
      ) : undefined,
      links: project && data.links && (
        <SidebarRowLinks
          project={project.name}
          label={names.project}
          about={project.about ?? ""}
          links={data.links}
          named={row.linkNames}
        />
      ),
    },
  };
}

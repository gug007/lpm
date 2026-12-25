import type { AwayProject } from "../peer/awayProjects";
import type { HostFolders } from "../peer/hostFolders";
import type { ProjectInfo } from "../types";
import { orderPeerProjects } from "./peerRowOrder";
import { peerSectionRows, type PeerRowItem } from "./peerSectionRows";

// Only what a row's place and name are worked out from: whatever a computer that
// is away was running, it isn't known to be now.
function unknownNow(project: AwayProject): ProjectInfo {
  return {
    ...project,
    session: project.name,
    running: false,
    services: [],
    allServices: [],
    actions: [],
    profiles: [],
    activeProfile: "",
    statusEntries: [],
    isRemote: false,
  };
}

// The rows of a computer that is away, in the places they had when it listed
// its projects last: its own folders and order, or this one's order for it.
export function awaySectionRows(
  away: AwayProject[],
  order: string[] | undefined,
  collapsedDecks: ReadonlySet<string>,
  folders?: HostFolders,
): PeerRowItem[] {
  const projects = away.map(unknownNow);
  return peerSectionRows(folders ? projects : orderPeerProjects(projects, order), [], collapsedDecks, folders).rows;
}

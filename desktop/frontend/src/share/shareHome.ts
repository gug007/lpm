import { tabHomeName } from "../components/ProjectNameDisplay";
import { prefixName } from "../peer/markers";
import type { HostedShare } from "../store/tabShares";
import type { ProjectInfo } from "../types";

type Shared = Pick<HostedShare, "project" | "machine">;

// The project a shared tab is in, as this machine's list has it: a paired
// machine names its own without saying whose it is.
export const shareProject = ({ project, machine }: Shared) => (machine ? prefixName(machine, project) : project);

// That project by the name the sidebar shows.
export const shareHome = (share: Shared, projects: Pick<ProjectInfo, "name" | "label" | "parentName">[]) =>
  tabHomeName(shareProject(share), projects);

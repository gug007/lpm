import { useBranchPr } from "../../store/branchPr";
import type { ProjectInfo } from "../../types";
import { BoardLanePull } from "./BoardLanePull";

/** An open pull request's next step: to merge it now or once its checks pass,
 *  or to see how far it has come when lpm takes it there. */
export function BoardLaneMerge({ project }: { project: ProjectInfo }) {
  const entry = useBranchPr((s) => s.entries[project.root]);
  if (!entry || entry.pr?.state !== "OPEN") return null;
  return <BoardLanePull project={project} pr={entry.pr} branch={entry.branch} />;
}

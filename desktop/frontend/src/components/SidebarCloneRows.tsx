import { useShallow } from "zustand/react/shallow";
import { useCloneRuns } from "../clone/cloneRuns";
import { SidebarCloneRow } from "./SidebarCloneRow";

// The clones on their way to one computer's part of the list: `slug` names a
// paired one, null is this one.
export function SidebarCloneRows({ slug }: { slug: string | null }) {
  const ids = useCloneRuns(
    useShallow((s) => s.runs.filter((run) => (run.request.target?.slug ?? null) === slug).map((run) => run.id)),
  );
  return ids.map((id) => <SidebarCloneRow key={id} id={id} />);
}

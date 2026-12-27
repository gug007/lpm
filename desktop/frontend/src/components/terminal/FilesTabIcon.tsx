import { useFilesView } from "../../store/filesView";
import { FolderIcon, SourceControlIcon } from "../icons";

export function FilesTabIcon({ id }: { id: string }) {
  const changesOnly = useFilesView((s) => s.views[id] === "changes");
  return changesOnly ? <SourceControlIcon /> : <FolderIcon />;
}

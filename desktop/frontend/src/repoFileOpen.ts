import { locatePath } from "./locate";
import { toast } from "./notifications/toast";
import { joinPath } from "./path";
import { openFileViewer } from "./store/fileViewer";

interface RepoFilePlace {
  line?: number;
  overDialog?: boolean;
}

/** Opens a file git or a pull request names. Whoever wrote the branch chose that
 *  name, so it's only ever a place in the project: `~` is a folder's name, and a
 *  path or a checked-out link that leads out isn't opened. */
export async function openRepoFile(
  root: string,
  path: string,
  { line = 0, overDialog }: RepoFilePlace = {},
): Promise<void> {
  const refuse = (description: string) => toast.error(`Couldn't open ${path}`, { description });
  if (path.split(/[\\/]/).includes("..")) return void refuse("It's outside this project.");
  try {
    const found = await locatePath(root, `./${path}`);
    if (found.leadsOut) return void refuse("It leads outside this project.");
  } catch (err) {
    return void refuse(String(err));
  }
  openFileViewer({ absPath: joinPath(root, path), line, col: line ? 1 : 0, projectRoot: root, overDialog });
}

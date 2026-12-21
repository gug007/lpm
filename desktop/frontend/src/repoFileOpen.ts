import { GitShowPrefix } from "../bridge/commands";
import { locatePath } from "./locate";
import { toast } from "./notifications/toast";
import { joinPath, normalizePath } from "./path";
import { openFileViewer } from "./store/fileViewer";

interface RepoFilePlace {
  line?: number;
  overDialog?: boolean;
  /** GitHub names a file from the top of the repository, which the project's
   *  folder may sit below. */
  fromTop?: boolean;
}

/** Opens a file git or a pull request names. Whoever wrote the branch chose that
 *  name, so it's only ever a place in the project, or in its repository when
 *  named from the top: `~` is a folder's name, and a path or a checked-out link
 *  that leads out isn't opened. */
export async function openRepoFile(
  root: string,
  path: string,
  { line = 0, overDialog, fromTop = false }: RepoFilePlace = {},
): Promise<void> {
  const refuse = (description: string) => toast.error(`Couldn't open ${path}`, { description });
  if (path.split(/[\\/]/).includes("..")) return void refuse("It's outside this project.");
  const [folder, name] = fromTop ? await placeFromTop(root, path) : [root, path];
  try {
    const found = await locatePath(folder, `./${name}`);
    if (found.leadsOut) return void refuse("It leads outside this project.");
  } catch (err) {
    return void refuse(String(err));
  }
  openFileViewer({ absPath: joinPath(folder, name), line, col: line ? 1 : 0, projectRoot: root, overDialog });
}

/** The folder to look in and the name there: the project's own when the file is
 *  in it, so an SSH project's host is the one asked, else the top of the repository. */
async function placeFromTop(root: string, path: string): Promise<[string, string]> {
  const prefix = String((await GitShowPrefix(root).catch(() => "")) ?? "");
  if (path.startsWith(prefix)) return [root, path.slice(prefix.length)];
  const up = prefix.split("/").length - 1;
  return [normalizePath(joinPath(root, "../".repeat(up))), path];
}

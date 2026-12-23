import type { FileDiffRequest } from "../../components/review/reviewSource";
import type { FileMark } from "../../fileTicks";
import type { CommandMap } from "../backend";
import { changeOf } from "./changedPictures";

// Stands in for Git's name for a file's contents; empty for no file.
function nameOf(text: string | undefined): string {
  if (!text) return "";
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = (hash * 33) ^ text.charCodeAt(i);
  return `${(hash >>> 0).toString(16)}-${text.length}`;
}

export const fileMarkCommands: CommandMap = {
  git_file_marks: ({ cwd, files, source, head }): Record<string, FileMark> =>
    Object.fromEntries(
      ((files as FileDiffRequest[]) ?? []).map(({ path }) => {
        const change = changeOf(cwd, path, source, head);
        return [path, { from: nameOf(change?.original), to: nameOf(change?.modified) }];
      }),
    ),
};

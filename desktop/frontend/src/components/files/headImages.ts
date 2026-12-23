import { isSourceImage } from "../fileMedia";
import { isChangedImage } from "../review/changedImage";
import type { ChangedImage } from "../review/ImageDiff";
import type { ChangedFile } from "./useChangedFiles";
import type { FileView } from "./useFileView";

/** The open file as the picture HEAD holds and the one on disk, where the view
 *  is of that; null shows the file some other way. */
export function headImages(root: string, files: readonly ChangedFile[], path: string | null, view: FileView): ChangedImage | null {
  if (!path || !isChangedImage(path)) return null;
  if (view !== (isSourceImage(path) ? "picture" : "diff")) return null;
  const file = files.find((f) => f.path === path);
  if (!file) return null;
  return { review: { root, mode: "working", base: "" }, path, status: file.status, oldPath: file.oldPath };
}

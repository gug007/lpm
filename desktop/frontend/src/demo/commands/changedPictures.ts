import { isSourceImage } from "../../components/fileMedia";
import type { ImageVersion, ShownVersion } from "../../components/review/changedImage";
import type { FileDiffRequest } from "../../components/review/reviewSource";
import { isPicture } from "./changeText";
import { branchChange, commitChange, type Sides } from "./history";
import { isTurn, turnChange } from "./lastTurn";
import { pullChange } from "./pulls";
import { projectAt } from "./state";

/** A sample picture as the bytes the app would read; null for any other file. */
export function pictureBytes(path: string, text: string | undefined): Pick<ShownVersion, "mimeType" | "data"> | null {
  if (text && isPicture(text)) {
    const [head, data] = text.split(";base64,");
    return { mimeType: head.slice("data:".length), data };
  }
  return text && isSourceImage(path) ? { mimeType: "image/svg+xml", data: btoa(text) } : null;
}

/** What a review of `source` compares for one file. */
export function changeOf(cwd: unknown, path: string, source: unknown, head: unknown): Sides | undefined {
  if (isTurn(head)) return turnChange(cwd, path);
  if (head) return commitChange(cwd, head, path) ?? pullChange(cwd, String(head), path);
  if (source === "base") return branchChange(cwd, path);
  return projectAt(String(cwd))?.git.changes.find((c) => c.path === path);
}

export function imageVersion({ cwd, file, side, source, head }: Record<string, unknown>): ImageVersion {
  const { path } = file as FileDiffRequest;
  const change = changeOf(cwd, path, source, head);
  const bytes = pictureBytes(path, side === "old" ? change?.original : change?.modified);
  return bytes ? { state: "shown", size: atob(bytes.data).length, ...bytes } : { state: "absent" };
}

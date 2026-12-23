import { GitImageVersion } from "../../../bridge/commands";
import { isImagePath } from "../../composerValue";
import { MACHINE } from "../../machineWords";
import { peerLacks } from "../../peer/lacks";
import { isPeerRoot, PEER_UPLOAD_MAX_BYTES } from "../../peer/markers";
import type { FileDiffRequest, ReviewMode } from "./reviewSource";

/** What a review compares, as gitimages.rs takes it. */
export interface ImageReview {
  root: string;
  mode: ReviewMode;
  base: string;
  head?: string;
}

export type ImageSide = "old" | "new";

/** One side of a changed picture, as gitimages.rs reads it. */
export type ImageVersion =
  | { state: "absent" }
  | { state: "tooLarge"; size: number }
  | { state: "notDownloaded" }
  | ShownVersion;

export interface ShownVersion {
  state: "shown";
  size: number;
  mimeType: string;
  data: string;
}

export type SideState = ImageVersion | { state: "loading" } | { state: "failed"; message: string };

const MAX_BYTES = 25 * 1024 * 1024;
const MORE_PICTURES_RE = /\.(avif|ico)$/i;

/** Whether a review shows the file as a picture. */
export const isChangedImage = (path: string) => isImagePath(path) || MORE_PICTURES_RE.test(path);

export const imageUrl = ({ mimeType, data }: ShownVersion) => `data:${mimeType};base64,${data}`;

/** What is known of a version before it's read: an added picture had none, and
 *  a deleted one has none left. */
export function unreadVersion(side: ImageSide, status: string | undefined): SideState {
  return { state: status === (side === "old" ? "added" : "deleted") ? "absent" : "loading" };
}

export async function readImageVersion(
  { root, mode, base, head }: ImageReview,
  file: FileDiffRequest,
  side: ImageSide,
): Promise<SideState> {
  const unread = unreadVersion(side, file.status);
  if (unread.state === "absent") return unread;
  const onPeer = isPeerRoot(root);
  try {
    return await GitImageVersion(root, file, side, mode, base, head, onPeer ? PEER_UPLOAD_MAX_BYTES : MAX_BYTES);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const tooOld = onPeer && peerLacks("git_image_version", err);
    return { state: "failed", message: tooOld ? `Update lpm on ${MACHINE.otherMachine} to see its pictures here.` : message };
  }
}

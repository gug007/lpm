import { isImagePath } from "../composerValue";
import type { AttachKind } from "./attachKinds";

const LOG = /\.log$/i;
// A project's own lpm config, or one of lpm's under ~/.lpm.
const CONFIG = /(^|[\\/])\.?lpm\.ya?ml$|[\\/]\.lpm[\\/].+\.ya?ml$/i;

/** What a dropped file goes in as: a log and an lpm config are reviewed first, as the paperclip's are. */
export function droppedKind(path: string): Exclude<AttachKind, "screenshot"> {
  if (isImagePath(path)) return "picture";
  if (LOG.test(path)) return "log";
  if (CONFIG.test(path)) return "config";
  return "file";
}

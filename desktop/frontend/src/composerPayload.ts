import { UploadAndQuoteForTerminal } from "../bridge/commands";
import { isImagePath, quoteImagePathForPaste } from "./composerValue";
import { toast } from "./notifications/toast";
import { shellQuote } from "./terminal-io";
import { attachesImages, splitByImageTokens } from "./components/composerEditor";
import { promptToEdit, sentPrompt } from "./conversation/pending";
import { peerSlugOf } from "./peer/markers";

interface Prompt {
  text: string;
  images: Record<string, string>;
}

const behind = new WeakMap<string[], Prompt>();

/** The prompt `payload` was made from, its images where they are on this computer. */
export function promptBehind(payload: string | string[]): Prompt {
  if (typeof payload === "string") return { text: payload, images: {} };
  return behind.get(payload) ?? promptToEdit(sentPrompt(payload));
}

// Resolve a message (its serialized text + token→path image map) into what the
// terminal receives: plain text when there are no images, or an ordered array of
// text runs and per-image bracketed pastes. Each image path is uploaded (scp'd)
// for a remote pane and passed through for a local one, kept in segment order
// and padded so a path-attaching agent keeps order; blank runs between chips are
// dropped. A literal "[Image #N]" the user typed (no mapped path) rides along as
// plain text.
//
// Resolved against the terminal it is going TO, never the one it came from: the
// upload has to land on that pane's host, so a prompt sent across projects is
// composed for its target. Rejects when an upload fails: the path it has here
// means nothing to an agent on that host.
export async function buildTerminalPayload(
  terminalId: string,
  text: string,
  images: Record<string, string>,
): Promise<string | string[]> {
  if (!attachesImages(text, images)) return text;
  const isRemotePeer = peerSlugOf(terminalId) !== null;
  const parts = await Promise.all(
    splitByImageTokens(text).map(async (s) => {
      const path = s.image === null ? undefined : images[s.image];
      if (path === undefined) return s.text;
      // For a peer terminal the path is already host-valid — the host wrote the
      // file when the chip was attached — so there is nothing to upload here,
      // only the same paste formatting the host would have applied.
      if (isRemotePeer) {
        return ` ${isImagePath(path) ? quoteImagePathForPaste(path) : shellQuote(path)} `;
      }
      const uploaded = await UploadAndQuoteForTerminal(terminalId, [path]);
      return ` ${uploaded || quoteImagePathForPaste(path)} `;
    }),
  );
  const payload = parts.filter((p) => p.trim().length > 0);
  behind.set(payload, { text, images });
  return payload;
}

// Says why a prompt stayed where it was. Null, so a send can stop on it.
export function toastUploadFailed(err: unknown): null {
  toast.error("Couldn't upload the image", { description: `The prompt wasn't sent. ${String(err)}` });
  return null;
}

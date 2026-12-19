import { useState } from "react";
import { PickSupportFile } from "../../bridge/commands";
import { toast } from "../notifications/toast";
import { basename } from "../path";
import { messageOf } from "../undoTurn/undoTurn";
import { ATTACH_KINDS, type AttachKind } from "./attachKinds";
import type { ReviewedKind } from "./supportAttachments";
import type { SupportAttachment } from "./supportChatStore";
import { droppedKind } from "./supportDrop";

/** Text shown for review before it's attached: lpm's own, or a dropped `file`. */
export interface AttachReview {
  kind: ReviewedKind;
  file?: string;
}

// What the user attaches to a report before sending it. Log lines and a
// config open for review first, one at a time when several were dropped; a
// screenshot, a recording, a picture and a file go on as they are.
export function useSupportAttachments(
  screenshot?: () => Promise<string>,
  record?: () => Promise<SupportAttachment | null>,
) {
  const [attachments, setAttachments] = useState<SupportAttachment[]>([]);
  const [reviews, setReviews] = useState<AttachReview[]>([]);

  const add = (attachment: SupportAttachment) => setAttachments((list) => [...list, attachment]);
  const remove = (id: string) => setAttachments((list) => list.filter((a) => a.id !== id));
  const clear = () => setAttachments([]);
  const addPath = (kind: AttachKind, path: string) => add({ id: crypto.randomUUID(), kind, label: basename(path), path });

  const pick = async (kind: AttachKind) => {
    if (kind === "log" || kind === "config") return setReviews((queue) => [...queue, { kind }]);
    try {
      if (kind === "recording") {
        const recorded = await record?.();
        if (recorded) add(recorded);
        return;
      }
      if (kind !== "screenshot") {
        const path: string = await PickSupportFile();
        if (path) addPath(kind, path);
        return;
      }
      const path = await (screenshot?.() ?? "");
      if (path) add({ id: crypto.randomUUID(), kind, label: ATTACH_KINDS.screenshot.label, path });
    } catch (err) {
      toast.error(messageOf(err));
    }
  };

  const drop = (paths: string[]) => {
    const reviewed: AttachReview[] = [];
    for (const path of paths) {
      const kind = droppedKind(path);
      if (kind === "log" || kind === "config") reviewed.push({ kind, file: path });
      else addPath(kind, path);
    }
    if (reviewed.length) setReviews((queue) => [...queue, ...reviewed]);
  };

  return {
    attachments,
    add,
    remove,
    clear,
    pick,
    drop,
    review: reviews[0] ?? null,
    closeReview: () => setReviews((queue) => queue.slice(1)),
  };
}

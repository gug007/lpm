import { useState } from "react";
import { PickSupportFile } from "../../bridge/commands";
import { toast } from "../notifications/toast";
import { messageOf } from "../undoTurn/undoTurn";
import type { ReviewedKind } from "./supportAttachments";
import type { SupportAttachment } from "./supportChatStore";

const fileName = (path: string) => path.split(/[\\/]/).pop() || path;

// What the user attaches to a report before sending it. Log lines and a
// config open for review first; a screenshot and a file go on as they are.
export function useSupportAttachments(screenshot?: () => Promise<string>) {
  const [attachments, setAttachments] = useState<SupportAttachment[]>([]);
  const [review, setReview] = useState<ReviewedKind | null>(null);

  const add = (attachment: SupportAttachment) => setAttachments((list) => [...list, attachment]);
  const remove = (id: string) => setAttachments((list) => list.filter((a) => a.id !== id));
  const clear = () => setAttachments([]);

  const pick = async (kind: SupportAttachment["kind"]) => {
    if (kind === "log" || kind === "config") return setReview(kind);
    try {
      const path: string = kind === "screenshot" ? await (screenshot?.() ?? "") : await PickSupportFile();
      if (!path) return;
      add({ id: crypto.randomUUID(), kind, label: kind === "screenshot" ? "Screenshot of lpm" : fileName(path), path });
    } catch (err) {
      toast.error(messageOf(err));
    }
  };

  return { attachments, add, remove, clear, pick, review, closeReview: () => setReview(null) };
}

import { FileCog, FileText, Image, ScrollText, Video } from "lucide-react";
import { THIS_COMPUTER } from "../signin";
import type { SupportAttachment } from "./supportChatStore";

export type AttachKind = SupportAttachment["kind"];

/** Each kind of attachment as the paperclip's menu offers it and its chip shows it. */
export const ATTACH_KINDS: Record<AttachKind, { icon: typeof Image; label: string; note: string }> = {
  screenshot: { icon: Image, label: "Screenshot of lpm", note: "The window or one area of it" },
  picture: { icon: Image, label: "A picture", note: "" },
  log: { icon: ScrollText, label: "Lines from lpm's log", note: "You see and trim them first" },
  config: { icon: FileCog, label: "A project's lpm config", note: "Names and paths removed" },
  file: { icon: FileText, label: "A file…", note: `From anywhere on ${THIS_COMPUTER}` },
  recording: { icon: Video, label: "Screen recording", note: "Up to a minute of lpm, with your clicks" },
};

/** What the paperclip offers; a picture comes only by dropping it. */
export const MENU_KINDS: AttachKind[] = ["screenshot", "log", "config", "file", "recording"];

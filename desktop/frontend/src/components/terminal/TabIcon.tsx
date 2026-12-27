import { AppWindow, FileDiff, GitPullRequest, ListChecks, MessageSquare, SquareSlash } from "lucide-react";
import { actionTextColor } from "../../actionColors";
import type { TerminalInstance } from "../../paneTree";
import { EmojiMark } from "../EmojiMark";
import { BrainIcon, ClockIcon, LayersIcon, TerminalIcon } from "../icons";
import { BrowserTabIcon } from "./BrowserTabIcon";
import { FilesTabIcon } from "./FilesTabIcon";

export function TabIcon({ tab }: { tab: Pick<TerminalInstance, "id" | "kind" | "emoji" | "color"> }) {
  if (tab.kind === "browser") return <BrowserTabIcon id={tab.id} />;
  if (tab.kind === "memory") return <BrainIcon />;
  if (tab.kind === "toolkit") return <LayersIcon />;
  if (tab.kind === "files") return <FilesTabIcon id={tab.id} />;
  if (tab.kind === "automations") return <ClockIcon size={14} />;
  if (tab.kind === "commands") return <SquareSlash size={14} strokeWidth={1.75} />;
  if (tab.kind === "todos") return <ListChecks size={14} strokeWidth={1.75} />;
  if (tab.kind === "notes") return <MessageSquare size={14} strokeWidth={1.75} />;
  if (tab.kind === "pulls") return <GitPullRequest size={14} strokeWidth={1.75} />;
  if (tab.kind === "pull") return <FileDiff size={14} strokeWidth={1.75} />;
  if (tab.kind === "app" && !tab.emoji) return <AppWindow size={14} strokeWidth={1.75} />;
  if (tab.emoji)
    return (
      <span
        className="flex h-3.5 w-3.5 items-center justify-center text-[12px] leading-none"
        style={{ color: actionTextColor(tab.color) }}
      >
        <EmojiMark emoji={tab.emoji} />
      </span>
    );
  return <TerminalIcon />;
}

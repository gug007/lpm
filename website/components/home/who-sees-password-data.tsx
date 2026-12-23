import type { ReactNode } from "react";
import Image from "next/image";
import { AppWindow, Cloud, FileText } from "lucide-react";
import { AgentMark } from "./agent-mark";

export type Mode = "lpm" | "paste";

export type Tone = "sees" | "locked" | "never" | "unused";

export type Status = { tone: Tone; label: string };

export type Holder = {
  name: string;
  note: string;
  art: ReactNode;
  tile: string;
  status: Record<Mode, Status>;
};

const ICON = "h-5 w-5";

export const HOLDERS: Holder[] = [
  {
    name: "Your AI agent",
    note: "Claude Code or Codex",
    art: (
      <span className="flex items-center gap-0.5">
        <AgentMark agent="claude" className="h-4 w-4" />
        <AgentMark agent="codex" className="h-4 w-4" />
      </span>
    ),
    tile: "bg-[#D97757]/10 dark:bg-[#D97757]/15",
    status: {
      lpm: { tone: "never", label: "Never sees it" },
      paste: { tone: "sees", label: "Sees it" },
    },
  },
  {
    name: "The AI model",
    note: "Anthropic or OpenAI servers",
    art: <Cloud className={ICON} aria-hidden />,
    tile: "bg-gray-100 text-gray-600 dark:bg-gray-800/70 dark:text-gray-300",
    status: {
      lpm: { tone: "never", label: "Never gets it" },
      paste: { tone: "sees", label: "Sent every turn" },
    },
  },
  {
    name: "Chat history",
    note: "On disk, back on resume",
    art: <FileText className={ICON} aria-hidden />,
    tile: "bg-gray-100 text-gray-600 dark:bg-gray-800/70 dark:text-gray-300",
    status: {
      lpm: { tone: "never", label: "Nothing to keep" },
      paste: { tone: "sees", label: "Keeps it" },
    },
  },
  {
    name: "lpm",
    note: "On your computer",
    art: <Image src="/icon.png" alt="" width={26} height={26} className="h-6.5 w-6.5" />,
    tile: "bg-gray-700",
    status: {
      lpm: { tone: "locked", label: "Keeps it locked" },
      paste: { tone: "unused", label: "Not used" },
    },
  },
  {
    name: "The website",
    note: "Sentry, GitHub, Linear…",
    art: <AppWindow className={ICON} aria-hidden />,
    tile: "bg-gray-100 text-gray-600 dark:bg-gray-800/70 dark:text-gray-300",
    status: {
      lpm: { tone: "sees", label: "Receives it" },
      paste: { tone: "sees", label: "Receives it" },
    },
  },
];

export const MODES: { mode: Mode; label: string }[] = [
  { mode: "lpm", label: "With lpm" },
  { mode: "paste", label: "Pasted in the chat" },
];

export const MODE_TONE: Record<Mode, { text: string; dot: string }> = {
  lpm: {
    text: "text-green-700 dark:text-green-400",
    dot: "bg-green-100 dark:bg-green-400/15",
  },
  paste: {
    text: "text-orange-700 dark:text-orange-400",
    dot: "bg-orange-100 dark:bg-orange-400/15",
  },
};

export function holds(tone: Tone): boolean {
  return tone === "sees" || tone === "locked";
}

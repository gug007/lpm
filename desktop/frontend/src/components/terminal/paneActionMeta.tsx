import type { ReactNode } from "react";
import type { PaneActionId } from "../../paneActions";
import { GitPullRequest, ListChecks, MessageSquare, SquareSlash, Undo2 } from "lucide-react";
import { ClockIcon, FolderIcon, GlobeIcon, HistoryIcon, LayersIcon, SourceControlIcon } from "../icons";
import type { UtilityTabKind } from "./utilityTabToggle";
import { chordLabel } from "../../keys";

export interface PaneActionMeta {
  label: string;
  icon: ReactNode;
  shortcut?: string;
  // The utility tab the action shows, when it is one: a toolbar button for it
  // toggles the tab and lights up while the tab is in front.
  tab?: UtilityTabKind;
}

export const PANE_ACTION_META: Record<PaneActionId, PaneActionMeta> = {
  review: { label: "Review changes", icon: <SourceControlIcon />, shortcut: chordLabel({ key: "r", meta: true, shift: true }) },
  pulls: { label: "Pull requests", icon: <GitPullRequest size={14} strokeWidth={1.75} />, tab: "pulls" },
  files: { label: "Files", icon: <FolderIcon />, shortcut: chordLabel({ key: "e", meta: true, shift: true }), tab: "files" },
  /** @deprecated Agent setup is going away in a future release, so don't build on it. */
  toolkit: { label: "Agent setup", icon: <LayersIcon />, shortcut: chordLabel({ key: "k", meta: true, shift: true }), tab: "toolkit" },
  commands: { label: "Skills", icon: <SquareSlash size={14} strokeWidth={1.75} />, shortcut: chordLabel({ key: "o", meta: true, shift: true }), tab: "commands" },
  automations: { label: "Automations", icon: <ClockIcon size={14} />, shortcut: chordLabel({ key: "j", meta: true, shift: true }), tab: "automations" },
  todos: { label: "To-dos", icon: <ListChecks size={14} strokeWidth={1.75} />, tab: "todos" },
  notes: { label: "Notes", icon: <MessageSquare size={14} strokeWidth={1.75} />, shortcut: chordLabel({ key: "n", meta: true, shift: true }), tab: "notes" },
  browser: { label: "Open browser", icon: <GlobeIcon /> },
  resume: { label: "Resume session", icon: <HistoryIcon /> },
  undoTurn: { label: "Undo last turn…", icon: <Undo2 size={14} strokeWidth={1.75} /> },
};

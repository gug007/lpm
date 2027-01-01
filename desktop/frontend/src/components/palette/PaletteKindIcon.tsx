import {
  Archive,
  ArrowRight,
  CircleCheck,
  Coffee,
  FileCode,
  Folder,
  GitBranch,
  GitPullRequest,
  List,
  MessageSquare,
  Play,
  Plus,
  Server,
  Settings,
  Slash,
  SquareTerminal,
  type LucideIcon,
} from "lucide-react";
import type { PaletteItem, PaletteKind } from "../../palette/types";

const ICONS: Record<PaletteKind, LucideIcon> = {
  tab: SquareTerminal,
  project: Folder,
  service: Server,
  action: Play,
  git: GitBranch,
  command: ArrowRight,
  skill: Slash,
  todo: CircleCheck,
  awake: Coffee,
  setting: Settings,
  file: FileCode,
  chat: MessageSquare,
};

const OWN: Record<NonNullable<PaletteItem["icon"]>, LucideIcon> = {
  add: Plus,
  archive: Archive,
  pull: GitPullRequest,
  list: List,
};

export function PaletteKindIcon({ kind, icon }: { kind: PaletteKind; icon?: PaletteItem["icon"] }) {
  const Icon = icon ? OWN[icon] : ICONS[kind];
  return <Icon size={14} strokeWidth={1.75} aria-hidden="true" />;
}

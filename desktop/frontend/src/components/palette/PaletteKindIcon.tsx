import {
  ArrowRight,
  CircleCheck,
  Folder,
  MessageSquare,
  Play,
  Server,
  Settings,
  Slash,
  SquareTerminal,
  type LucideIcon,
} from "lucide-react";
import type { PaletteKind } from "../../palette/types";

const ICONS: Record<PaletteKind, LucideIcon> = {
  tab: SquareTerminal,
  project: Folder,
  service: Server,
  action: Play,
  command: ArrowRight,
  skill: Slash,
  todo: CircleCheck,
  setting: Settings,
  chat: MessageSquare,
};

export function PaletteKindIcon({ kind }: { kind: PaletteKind }) {
  const Icon = ICONS[kind];
  return <Icon size={14} strokeWidth={1.75} aria-hidden="true" />;
}

import type { LucideIcon } from "lucide-react";

interface SidebarRowCountProps {
  Icon: LucideIcon;
  iconSize: number;
  count: number;
  title: string;
}

// A count where no card opens from it: a project's pinned copy, the Row
// builder's.
export function SidebarRowCount({ Icon, iconSize, count, title }: SidebarRowCountProps) {
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 tabular-nums" title={title}>
      <Icon size={iconSize} aria-hidden />
      {count}
    </span>
  );
}

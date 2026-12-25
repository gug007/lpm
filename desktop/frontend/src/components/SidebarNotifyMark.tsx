import { useRenderAt } from "../hooks/useRenderAt";
import { effectiveLevel, isMuted, notifyMarkText } from "../projectNotify";
import { LEVEL_ICON } from "../projectNotifyIcons";
import { useSettingsStore } from "../store/settings";
import { SidebarNotifyBell } from "./SidebarNotifyBell";

interface SidebarNotifyMarkProps {
  projectName: string;
  label: string;
  // The project it was duplicated from, whose setting it follows until it has
  // its own.
  original?: string | null;
  // Only shows how the project is set: a row being ticked takes every click.
  passive?: boolean;
}

// A small bell beside a project's name while it's quieter than usual on this
// computer: crossed out while muted or off, a bell with a minus when it only
// speaks up for an agent that needs you. Gone again when a mute lifts, and a
// click away from being undone.
export function SidebarNotifyMark({ projectName, label, original, passive = false }: SidebarNotifyMarkProps) {
  const own = useSettingsStore((s) => s.projectNotify?.[projectName]);
  const inherited = useSettingsStore((s) => (original ? s.projectNotify?.[original] : undefined));
  const policy = own ?? inherited;
  const now = Date.now();
  useRenderAt(policy && isMuted(policy, now) ? policy.mutedUntil! : null);
  if (!policy) return null;
  const what = notifyMarkText(policy, now);
  if (!what) return null;
  if (!passive) {
    return (
      <SidebarNotifyBell target={{ name: projectName, original }} label={label} policy={policy} what={what} now={now} />
    );
  }
  const Icon = LEVEL_ICON[effectiveLevel(policy, now)];
  return (
    <span title={what} aria-label={what} className="flex shrink-0 items-center text-[var(--text-muted)]">
      <Icon size={11} strokeWidth={1.75} />
    </span>
  );
}

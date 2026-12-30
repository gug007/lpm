import { useHostSettings } from "../peer/useHostSettings";
import { useSettingsStore } from "../store/settings";

interface SidebarUsageNoReadingProps {
  provider: string;
  // The paired machine the row is about; null for this computer.
  host: string | null;
}

/** Why a tool's row has no limits to show: Claude's are read only once that is
 *  turned on, on the computer whose usage it is, which a click leads to. */
export function SidebarUsageNoReading({ provider, host }: SidebarUsageNoReadingProps) {
  const claude = provider === "claude";
  const here = useSettingsStore((s) => s.claudeLimitsEnabled ?? false);
  const there = useHostSettings(claude ? host : null);
  const off = claude && (host ? there?.claudeLimitsEnabled === false : !here);
  if (!off) return <span className="opacity-70">Limits show after its next reply.</span>;
  return (
    <>
      <span className="opacity-70">Claude's 5-hour and weekly limits are off.</span>
      <span className="font-medium">Click to turn them on</span>
    </>
  );
}

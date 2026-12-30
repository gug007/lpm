import { ChevronDown, User } from "lucide-react";
import { LaunchpadAccountRows, type LaunchpadAccountRowsProps } from "./LaunchpadAccountRows";
import { LaunchpadFooterMenu } from "./LaunchpadFooterMenu";

const PANEL_WIDTH = 288;

interface LaunchpadAccountMenuProps extends Omit<LaunchpadAccountRowsProps, "current" | "onPick" | "onClose"> {
  // Picked for this session; null leaves it to the project.
  picked: string | null;
  onPick: (account: string | null) => void;
}

/** Beside the launchpad's folders: the account this session starts on, and the
 *  others to start it on instead. */
export function LaunchpadAccountMenu({ accounts, picked, onPick, ...menu }: LaunchpadAccountMenuProps) {
  const { own } = menu;
  const current = accounts.find((a) => a.id === picked)?.id ?? own;
  const label = accounts.find((a) => a.id === current)?.label ?? "";
  return (
    <LaunchpadFooterMenu
      width={PANEL_WIDTH}
      label="Start this session on"
      triggerLabel={`Account: ${label}`}
      title="The account this session starts on"
      triggerClassName="min-w-0 max-w-[160px] shrink text-[var(--text-primary)]"
      panelClassName="py-1"
      trigger={
        <>
          <User size={13} strokeWidth={1.75} className="shrink-0" />
          <span className="min-w-0 truncate leading-normal">{label}</span>
          <ChevronDown size={12} strokeWidth={2} className="shrink-0 text-[var(--text-muted)]" />
        </>
      }
    >
      {(close) => (
        <LaunchpadAccountRows
          {...menu}
          accounts={accounts}
          current={current}
          onPick={(id) => onPick(id === own ? null : id)}
          onClose={close}
        />
      )}
    </LaunchpadFooterMenu>
  );
}

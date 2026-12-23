import { useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { LaunchpadOption, LaunchpadTab } from "../../launchpadAgentActions";
import { LaunchpadMark } from "../LaunchpadMark";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuShell } from "../ui/ContextMenuShell";

interface ShipAgentMenuProps {
  tabs: LaunchpadTab[];
  picked: LaunchpadOption;
  onPick: (option: LaunchpadOption) => void;
}

/** The agent that fixes failing checks, in the switch's own words, and the
 *  others behind it when there are any. */
export function ShipAgentMenu({ tabs, picked, onPick }: ShipAgentMenuProps) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const options = tabs.flatMap((tab) => tab.options);
  if (options.length < 2) return <>{picked.label}</>;
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Pick another agent"
        onClick={() => setOpen((v) => !v)}
        className="-mx-0.5 inline-flex items-center gap-0.5 rounded px-0.5 underline decoration-[var(--text-muted)] decoration-dotted underline-offset-[3px] outline-none hover:bg-[var(--bg-hover)] focus-visible:ring-1 focus-visible:ring-[var(--text-muted)]"
      >
        {picked.label}
        <ChevronDown size={12} className="text-[var(--text-muted)]" aria-hidden />
      </button>
      {open && buttonRef.current && (
        <ContextMenuShell anchor={buttonRef.current} align="start" minWidth={180} onClose={() => setOpen(false)}>
          {options.map((option) => (
            <ContextMenuItem
              key={option.id}
              icon={<LaunchpadMark agent={option.agent} emoji={option.emoji} size={12} />}
              label={option.label}
              selected={option.id === picked.id}
              onClick={() => {
                onPick(option);
                setOpen(false);
              }}
            />
          ))}
        </ContextMenuShell>
      )}
    </>
  );
}

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { UsageMachineOption } from "../hooks/useUsageMachine";
import { MACHINE } from "../machineWords";
import { MachineIcon } from "./MachineIcon";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuShell } from "./ui/ContextMenuShell";

interface UsageMachineMenuProps {
  host: string | null;
  name: string | null;
  others: UsageMachineOption[];
  onPick: (slug: string | null) => void;
}

/** The Usage window's pick of which computer's plan usage to show. */
export function UsageMachineMenu({ host, name, others, onPick }: UsageMachineMenuProps) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);

  const pick = (slug: string | null) => () => {
    setAt(null);
    if (slug !== host) onPick(slug);
  };
  const check = (on: boolean) => (
    <span className="flex w-3.5 justify-center text-[var(--accent-blue)]">{on && <Check size={13} />}</span>
  );
  const current = name ?? MACHINE.ThisMachineTitle;
  const server = others.some((o) => o.slug === host && o.server);

  return (
    <>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={at !== null}
        aria-label={`Usage on ${current}`}
        onMouseDown={(e) => {
          if (at) e.stopPropagation();
        }}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setAt(at ? null : { x: rect.right, y: rect.bottom + 4 });
        }}
        className="flex h-8 max-w-[220px] items-center gap-2 rounded-md border border-[var(--border)] pl-2.5 pr-2 text-xs font-medium text-[var(--text-secondary)] transition-colors duration-[120ms] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)]"
      >
        <span className="flex shrink-0 items-center">
          <MachineIcon server={server} />
        </span>
        <span className="truncate">{current}</span>
        <ChevronDown size={13} className="shrink-0 text-[var(--text-muted)]" />
      </button>
      {at && (
        <ContextMenuShell x={at.x} y={at.y} align="end" minWidth={220} onClose={() => setAt(null)}>
          <ContextMenuItem
            icon={<MachineIcon server={false} />}
            label={MACHINE.ThisMachineTitle}
            trailing={check(host === null)}
            onClick={pick(null)}
          />
          {others.map((machine) => (
            <ContextMenuItem
              key={machine.slug}
              icon={<MachineIcon server={machine.server} />}
              label={machine.name}
              trailing={check(machine.slug === host)}
              onClick={pick(machine.slug)}
            />
          ))}
        </ContextMenuShell>
      )}
    </>
  );
}

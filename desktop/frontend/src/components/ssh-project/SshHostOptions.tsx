import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, Plus, Server } from "lucide-react";
import type { main } from "../../../bridge/models";
import { sshHostAddress } from "../../sshConfigHosts";

export const MANUAL_HOST = "__manual__";

// The servers in this computer's SSH config and "Another server…", which takes
// the keyboard as it appears: arrow keys move, Enter picks.
export function SshHostOptions({
  hosts,
  value,
  className,
  onPick,
}: {
  hosts: main.SSHConfigHost[];
  value: string;
  className: string;
  onPick: (value: string) => void;
}) {
  const ids = useId();
  const list = useRef<HTMLDivElement>(null);
  const options = [...hosts.map((h) => h.name), MANUAL_HOST];
  const [active, setActive] = useState(Math.max(0, options.indexOf(value)));
  const last = options.length - 1;
  const at = Math.min(active, last);

  useEffect(() => list.current?.focus({ preventScroll: true }), []);

  const move = (to: number) => {
    const next = Math.min(last, Math.max(0, to));
    setActive(next);
    document.getElementById(`${ids}-${next}`)?.scrollIntoView?.({ block: "nearest" });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const go: Record<string, () => void> = {
      ArrowDown: () => move(at + 1),
      ArrowUp: () => move(at - 1),
      Home: () => move(0),
      End: () => move(last),
      Enter: () => onPick(options[at]),
      " ": () => onPick(options[at]),
    };
    if (!go[e.key] || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    go[e.key]();
  };

  const row = (index: number) => ({
    id: `${ids}-${index}`,
    type: "button" as const,
    role: "option",
    tabIndex: -1,
    "aria-selected": options[index] === value,
    onMouseMove: () => setActive(index),
    onClick: () => onPick(options[index]),
    className: `flex w-full items-center gap-3 px-3 py-1.5 text-left text-[13px] ${index === at ? "bg-[var(--bg-hover)]" : ""}`,
  });
  const check = <Check size={13} className="ml-auto shrink-0 text-[var(--text-primary)]" />;

  return (
    <div
      ref={list}
      role="listbox"
      aria-label="Server"
      aria-activedescendant={`${ids}-${at}`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      className={`overflow-y-auto border border-[var(--border)] py-1 outline-none ${className}`}
    >
      {hosts.map((h, i) => (
        <button key={h.name} {...row(i)}>
          <Server size={13} className="shrink-0 text-[var(--text-muted)]" />
          <span className="w-[104px] shrink-0 truncate text-[var(--text-primary)]" title={h.name}>
            {h.name}
          </span>
          <span className="min-w-0 truncate text-[12px] text-[var(--text-muted)]">{sshHostAddress(h)}</span>
          {h.name === value && check}
        </button>
      ))}
      <div className="my-1 border-t border-[var(--border)]" />
      <button {...row(last)}>
        <Plus size={13} className="shrink-0 text-[var(--text-muted)]" />
        <span className="text-[var(--text-secondary)]">Another server…</span>
        {value === MANUAL_HOST && check}
      </button>
    </div>
  );
}

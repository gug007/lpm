export function CmdChip({ cmd }: { cmd: string }) {
  const shown = cmd.length > 34 ? `${cmd.slice(0, 33)}…` : cmd;
  return (
    <code
      title={cmd}
      className="rounded bg-[var(--bg-secondary)] px-1 py-px font-mono text-[11px] text-[var(--text-primary)]"
    >
      {shown}
    </code>
  );
}

interface RemovalTickProps {
  label: string;
  checked: boolean;
  onToggle: () => void;
}

// Whether a project goes along in a delete of several.
export function RemovalTick({ label, checked, onToggle }: RemovalTickProps) {
  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={onToggle}
      aria-label={`Delete ${label}`}
      className="mr-1 h-3.5 w-3.5 shrink-0 cursor-pointer accent-[var(--accent-blue)]"
    />
  );
}

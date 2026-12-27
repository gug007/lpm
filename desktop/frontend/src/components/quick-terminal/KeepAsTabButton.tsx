import { PanelTopIcon } from "../icons";

interface KeepAsTabButtonProps {
  disabled: boolean;
  onClick: () => void;
}

export function KeepAsTabButton({ disabled, onClick }: KeepAsTabButtonProps) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      disabled={disabled}
      className="flex h-[22px] shrink-0 items-center gap-1.5 rounded-md border border-[var(--border)] px-2 text-[11px] font-medium hover:bg-[var(--bg-hover)] disabled:opacity-50"
    >
      <span className="text-[var(--text-secondary)] [&>svg]:h-3 [&>svg]:w-3">
        <PanelTopIcon />
      </span>
      Keep as tab
    </button>
  );
}

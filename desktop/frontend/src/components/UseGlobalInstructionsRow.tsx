import { Toggle } from "./ui/Toggle";

interface UseGlobalInstructionsRowProps {
  on: boolean;
  // In a git dialog's small panel rather than on a page.
  compact?: boolean;
  onChange: (on: boolean) => void;
}

// Whether a project takes the global AI instructions, or goes by its repo's rules.
export function UseGlobalInstructionsRow({ on, compact = false, onChange }: UseGlobalInstructionsRowProps) {
  return (
    <div className={`flex items-center justify-between ${compact ? "gap-3" : "gap-6"}`}>
      <div className="min-w-0">
        <p className={`font-medium text-[var(--text-primary)] ${compact ? "text-[11px]" : "text-[13px]"}`}>
          Use global instructions
        </p>
        <p className={`mt-0.5 text-[var(--text-muted)] ${compact ? "text-[11px] leading-snug" : "text-[12px]"}`}>
          When off, commits, pull requests and branch names in this project follow the repo's own rules, such as
          AGENTS.md, or lpm's default if it has none.
        </p>
      </div>
      <Toggle enabled={on} onChange={onChange} aria-label="Use global instructions" />
    </div>
  );
}

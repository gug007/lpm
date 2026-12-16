import { CheckIcon } from "../icons";

/** The solid check on the picked row of a list of choices. */
export function SelectedMark() {
  return (
    <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-claude-text)] text-[var(--bg-primary)] [&_svg]:h-2.5 [&_svg]:w-2.5">
      <CheckIcon />
    </span>
  );
}

import { Pencil } from "lucide-react";
import { basename } from "../path";
import { BTN_ON_NOTE } from "./ui/buttons";

/** Says a commit leaves out edits still unsaved in a tab. */
export function CommitUnsavedNote({
  paths,
  disabled,
  onSave,
}: {
  paths: readonly string[];
  disabled: boolean;
  onSave: () => void;
}) {
  if (paths.length === 0) return null;
  const one = paths.length === 1;
  return (
    <div className="flex shrink-0 items-center gap-2 rounded-lg bg-[color-mix(in_srgb,var(--accent-amber)_12%,transparent)] py-1.5 pl-2.5 pr-2 text-[12px] leading-snug text-[var(--text-secondary)]">
      <Pencil size={13} aria-hidden className="shrink-0 text-[var(--accent-amber)]" />
      <p role="status" title={one ? undefined : paths.join("\n")} className="min-w-0 flex-1 break-words">
        <span className="font-medium text-[var(--text-primary)]">{one ? basename(paths[0]) : `${paths.length} files`}</span>{" "}
        {one ? "has" : "have"} edits you haven't saved. They won't be in this commit.
      </p>
      <button type="button" onClick={onSave} disabled={disabled} className={BTN_ON_NOTE}>
        {one ? "Save it" : "Save them"}
      </button>
    </div>
  );
}

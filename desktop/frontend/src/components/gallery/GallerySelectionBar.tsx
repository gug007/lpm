import type { ReactNode } from "react";
import { AtSign, Copy, Trash2, X } from "lucide-react";
import type { GalleryItem } from "../../gallery/galleryModel";
import { trashGalleryItems } from "../../gallery/galleryTrash";
import { stripMarker } from "../../peer/markers";
import { trashName } from "../../platform";
import { copyText } from "../files/fileActions";
import { mentionPicksHint, mentionPicksInPrompt, projectForPicks } from "./galleryActions";

const ACTION =
  "flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[7px] px-2.5 text-[12px] font-medium outline-none transition-colors hover:bg-[var(--bg-hover)] focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent";

// What can be done with every ticked file at once, over the bottom of the grid.
export function GallerySelectionBar({
  picked,
  fallbackProject,
  projectName,
  onDone,
}: {
  picked: GalleryItem[];
  // Where files of several projects go into a message box.
  fallbackProject: string | null;
  projectName: (project: string) => string;
  onDone: () => void;
}) {
  const project = projectForPicks(picked, fallbackProject);
  const { ready, hint } = mentionPicksHint(picked, project, projectName);
  const act = (icon: ReactNode, label: string, onClick: () => void, rest: { title?: string; disabled?: boolean } = {}) => (
    <button type="button" onClick={onClick} className={ACTION} {...rest}>
      {icon}
      {label}
    </button>
  );
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 flex justify-center px-3">
      <div
        role="toolbar"
        aria-label="Picked files"
        className="pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[11px] border border-[var(--border)] bg-[var(--bg-secondary)] py-[5px] pl-3.5 pr-1.5 text-[var(--text-primary)] shadow-2xl"
      >
        <span aria-live="polite" className="mr-2 shrink-0 whitespace-nowrap text-[12px] font-semibold tabular-nums">
          {picked.length} picked
        </span>
        <span aria-hidden className="mr-1 h-4 w-px shrink-0 bg-[var(--border)]" />
        {act(<AtSign size={13} />, "Use in prompt", () => project && mentionPicksInPrompt(picked, project) && onDone(), {
          title: hint,
          disabled: !ready,
        })}
        {act(<Copy size={13} />, picked.length === 1 ? "Copy path" : "Copy paths", () => {
          const paths = picked.map((item) => stripMarker(item.path));
          void copyText(paths.join("\n"), paths.length === 1 ? "Path copied" : `${paths.length} paths copied`);
        })}
        {act(<Trash2 size={13} />, `Move to ${trashName()}`, () => {
          trashGalleryItems(picked);
          onDone();
        })}
        <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-[var(--border)]" />
        <button type="button" aria-label="Clear" title="Clear (Esc)" onClick={onDone} className={`${ACTION} w-7 justify-center px-0 text-[var(--text-muted)]`}>
          <X size={14} />
        </button>
      </div>
    </div>
  );
}

import { ChevronRightIcon, FolderIcon } from "./icons";

// Rows out of view aren't laid out: a folder can hold thousands.
export function FolderListRow({ name, disabled, onOpen }: { name: string; disabled: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={disabled}
      className="group flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-[var(--text-primary)] transition-colors [contain-intrinsic-size:auto_36px] [content-visibility:auto] hover:bg-[var(--bg-hover)] disabled:opacity-40"
    >
      <span className="shrink-0 text-[#facc15] [&_svg]:h-4 [&_svg]:w-4">
        <FolderIcon />
      </span>
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <span className="shrink-0 text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100">
        <ChevronRightIcon />
      </span>
    </button>
  );
}

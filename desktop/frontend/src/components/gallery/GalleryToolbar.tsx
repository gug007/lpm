import { Search } from "lucide-react";
import type { GalleryKindFilter } from "../../gallery/galleryModel";
import { SegmentedControl } from "../ui/SegmentedControl";

export interface GalleryProjectChip {
  project: string;
  label: string;
  count: number;
}

interface GalleryToolbarProps {
  kind: GalleryKindFilter;
  counts: Record<GalleryKindFilter, number>;
  onKind: (kind: GalleryKindFilter) => void;
  // The projects that made something, while every project is shown.
  chips: GalleryProjectChip[] | null;
  onChip: (project: string) => void;
  query: string;
  onQuery: (query: string) => void;
}

const KINDS: { value: GalleryKindFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "image", label: "Images" },
  { value: "video", label: "Videos" },
];

export function GalleryToolbar({ kind, counts, onKind, chips, onChip, query, onQuery }: GalleryToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <SegmentedControl
        ariaLabel="Kind"
        value={kind}
        onChange={onKind}
        options={KINDS.map((k) => ({
          value: k.value,
          label: (
            <span className="flex items-center gap-1.5">
              {k.label}
              <span className="font-normal tabular-nums opacity-75">{counts[k.value]}</span>
            </span>
          ),
        }))}
      />
      {chips && chips.length > 0 && (
        <>
          <span aria-hidden="true" className="h-4 w-px bg-[var(--border)]" />
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            {chips.map((c) => (
              <button
                key={c.project}
                type="button"
                onClick={() => onChip(c.project)}
                title={`Open ${c.label}’s gallery`}
                className="flex h-[26px] items-center gap-1.5 rounded-md px-2 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <span className="max-w-[160px] truncate">{c.label}</span>
                <span className="font-normal tabular-nums opacity-75">{c.count}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <span className="flex-1" />
      <label className="flex h-7 w-60 max-w-full items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] px-2 text-[12px] text-[var(--text-muted)] focus-within:border-[var(--text-muted)]">
        <Search size={13} className="shrink-0" />
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search prompts and files"
          aria-label="Search prompts and file names"
          className="min-w-0 flex-1 bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
      </label>
    </div>
  );
}

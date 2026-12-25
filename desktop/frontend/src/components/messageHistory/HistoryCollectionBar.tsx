import { useState } from "react";
import { AlarmClock } from "lucide-react";
import {
  COLLECTION_ALL,
  COLLECTION_DRAFTS,
  COLLECTION_FAVORITES,
  COLLECTION_SCHEDULED,
  type Folder,
} from "../../store/messageHistory";
import { FolderIcon, HistoryIcon, PlusIcon, SquarePenIcon, StarIcon } from "../icons";
import { NewFolderInput } from "../NewFolderInput";
import { HistoryCollectionChip } from "./HistoryCollectionChip";

interface HistoryCollectionBarProps {
  collection: string;
  // Null when the Scheduled collection isn't offered here.
  scheduledCount: number | null;
  folders: Folder[];
  onSelect: (collection: string) => void;
  onDeleteFolder: (folder: Folder) => void;
}

export function HistoryCollectionBar({
  collection,
  scheduledCount,
  folders,
  onSelect,
  onDeleteFolder,
}: HistoryCollectionBarProps) {
  const [creating, setCreating] = useState(false);

  return (
    <div className="flex min-w-0 items-center gap-1">
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]">
        <HistoryCollectionChip
          active={collection === COLLECTION_ALL}
          onClick={() => onSelect(COLLECTION_ALL)}
          icon={<HistoryIcon />}
        >
          All
        </HistoryCollectionChip>
        <HistoryCollectionChip
          active={collection === COLLECTION_FAVORITES}
          onClick={() => onSelect(COLLECTION_FAVORITES)}
          icon={<StarIcon filled={collection === COLLECTION_FAVORITES} />}
        >
          Favorites
        </HistoryCollectionChip>
        <HistoryCollectionChip
          active={collection === COLLECTION_DRAFTS}
          onClick={() => onSelect(COLLECTION_DRAFTS)}
          icon={<SquarePenIcon />}
        >
          Drafts
        </HistoryCollectionChip>
        {scheduledCount !== null && (
          <HistoryCollectionChip
            active={collection === COLLECTION_SCHEDULED}
            onClick={() => onSelect(COLLECTION_SCHEDULED)}
            icon={<AlarmClock strokeWidth={1.75} />}
            count={scheduledCount}
          >
            Scheduled
          </HistoryCollectionChip>
        )}
        {folders.map((f) => (
          <HistoryCollectionChip
            key={f.id}
            active={collection === f.id}
            onClick={() => onSelect(f.id)}
            icon={<FolderIcon />}
            count={f.count}
            onDelete={() => onDeleteFolder(f)}
          >
            {f.name}
          </HistoryCollectionChip>
        ))}
      </div>
      {creating ? (
        <NewFolderInput
          className="h-[26px] w-28 shrink-0 rounded-lg border border-[var(--border)] bg-transparent px-2.5 text-[11px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          onCreated={(folder) => {
            setCreating(false);
            onSelect(folder.id);
          }}
          onCancel={() => setCreating(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setCreating(true)}
          title="New folder"
          className="flex h-[26px] shrink-0 items-center justify-center rounded-lg px-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] [&>svg]:h-3.5 [&>svg]:w-3.5"
        >
          <PlusIcon />
        </button>
      )}
    </div>
  );
}

import { useState } from "react";
import { renameFolder, type Folder } from "../../store/messageHistory";
import { FolderNameInput } from "../FolderNameInput";
import { FolderIcon } from "../icons";
import { HistoryCollectionChip } from "./HistoryCollectionChip";
import { HistoryFolderMenu } from "./HistoryFolderMenu";

export const FOLDER_FIELD =
  "h-[26px] w-28 shrink-0 rounded-lg border border-[var(--border)] bg-transparent px-2.5 text-[11px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]";

interface HistoryFolderChipProps {
  folder: Folder;
  active: boolean;
  onSelect: () => void;
  onDelete: () => void;
  // Its name was edited, or left as it was: the search field takes the keys again.
  onRenamed: () => void;
}

// A folder's pill: a click opens it, a right-click renames or deletes it.
export function HistoryFolderChip({ folder, active, onSelect, onDelete, onRenamed }: HistoryFolderChipProps) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState(false);

  if (renaming) {
    return (
      <FolderNameInput
        name={folder.name}
        className={FOLDER_FIELD}
        onSubmit={(name) => void renameFolder(folder.id, name).then(() => setRenaming(false)).then(onRenamed)}
        onCancel={() => setRenaming(false)}
      />
    );
  }
  return (
    <>
      <HistoryCollectionChip
        active={active}
        onClick={onSelect}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenu({ x: e.clientX, y: e.clientY });
        }}
        icon={<FolderIcon />}
        count={folder.count}
      >
        {folder.name}
      </HistoryCollectionChip>
      {menu && (
        <HistoryFolderMenu
          {...menu}
          onRename={() => setRenaming(true)}
          onDelete={onDelete}
          onClose={() => setMenu(null)}
        />
      )}
    </>
  );
}

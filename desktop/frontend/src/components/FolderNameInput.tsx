import { useState } from "react";
import { isImeComposing } from "../imeComposing";

interface FolderNameInputProps {
  // The name it has now; empty for a new folder.
  name?: string;
  className: string;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}

// Shared inline field for a prompt folder's name, a new one's or a new name for
// one. data-folder-input lets the history popover's Escape guard cancel just
// this input instead of closing the whole popover.
export function FolderNameInput({ name = "", className, onSubmit, onCancel }: FolderNameInputProps) {
  const [value, setValue] = useState(name);
  return (
    <input
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (isImeComposing(e)) return;
        if (e.key === "Enter") onSubmit(value);
        if (e.key === "Escape") {
          e.stopPropagation();
          onCancel();
        }
      }}
      onBlur={onCancel}
      placeholder="Folder name"
      aria-label="Folder name"
      autoFocus
      data-folder-input
      className={className}
    />
  );
}

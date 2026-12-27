import { createFolder, type Folder } from "../store/messageHistory";
import { FolderNameInput } from "./FolderNameInput";

interface NewFolderInputProps {
  className: string;
  onCreated: (folder: Folder) => void;
  onCancel: () => void;
}

// Names a new folder, in the collection bar and the per-row move-to-folder menu.
export function NewFolderInput({ className, onCreated, onCancel }: NewFolderInputProps) {
  const submit = async (name: string) => {
    const folder = await createFolder(name);
    if (folder) onCreated(folder);
    else onCancel();
  };
  return <FolderNameInput className={className} onSubmit={(name) => void submit(name)} onCancel={onCancel} />;
}

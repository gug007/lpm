import { FileIcon } from "../icons";
import { BTN_SECONDARY } from "../ui/buttons";

interface FilesMissingProps {
  path: string;
  onFind: () => void;
  onClose: () => void;
}

/** What the editor shows once the open file is gone from the project. */
export function FilesMissing({ path, onFind, onClose }: FilesMissingProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 text-center">
      <span className="text-[var(--text-muted)]">
        <FileIcon size={22} />
      </span>
      <p className="mt-3 text-[14px] font-medium text-[var(--text-primary)]">This file is no longer here</p>
      <p className="mt-2 max-w-sm break-words text-[12px] leading-normal text-[var(--text-muted)]">
        {path} was moved, renamed or deleted, or isn't on this branch.
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={onFind} className={BTN_SECONDARY}>
          Find by name
        </button>
        <button type="button" onClick={onClose} className={BTN_SECONDARY}>
          Close file
        </button>
      </div>
    </div>
  );
}

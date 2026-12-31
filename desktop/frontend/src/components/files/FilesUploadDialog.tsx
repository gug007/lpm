import { shortList } from "../../count";
import { basename } from "../../path";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import type { UploadQuestion } from "./useFileUploads";

const LISTED = 5;

interface FilesUploadDialogProps {
  question: UploadQuestion | null;
  // The project's folder, for files that go straight into it.
  rootName: string;
  onAnswer: (choice: "replace" | "skip" | "cancel") => void;
}

export function FilesUploadDialog({ question, rootName, onAnswer }: FilesUploadDialogProps) {
  const taken = question?.taken ?? [];
  const one = taken.length === 1;
  const others = (question?.paths.length ?? 0) - taken.length;
  const folder = basename(question?.dir ?? "") || rootName;
  return (
    <ConfirmDialog
      open={question !== null}
      title={one ? `Replace ${taken[0]}?` : `Replace ${taken.length} files?`}
      variant="destructive"
      confirmLabel="Replace"
      secondaryLabel={others > 0 ? (one ? "Skip it" : "Skip them") : undefined}
      onSecondary={() => onAnswer("skip")}
      body={
        <span className="[overflow-wrap:anywhere]">
          {one ? (
            <>{folder} already has a file with this name. What it holds now is lost.</>
          ) : (
            <>
              {folder} already has {shortList(taken, LISTED)}. What they hold now is lost.
            </>
          )}
        </span>
      }
      onCancel={() => onAnswer("cancel")}
      onConfirm={() => onAnswer("replace")}
    />
  );
}

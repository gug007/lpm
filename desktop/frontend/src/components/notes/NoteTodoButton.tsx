import { useState } from "react";
import { ListChecks } from "lucide-react";
import type { notes } from "../../../bridge/models";
import { ICON_ACTION } from "../ui/buttons";
import { Tooltip } from "../ui/Tooltip";
import { keepNoteAsTodo } from "./keepNoteAsTodo";

interface NoteTodoButtonProps {
  // Whose note it is, and whose to-dos it goes to.
  projectName: string;
  tabProject: string;
  note: notes.Message;
}

// Files the note in the to-dos of its tab's project; the note stays.
export function NoteTodoButton({ projectName, tabProject, note }: NoteTodoButtonProps) {
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    await keepNoteAsTodo(projectName, tabProject, note);
    setSaving(false);
  };
  return (
    <Tooltip content="Save as to-do" side="bottom">
      <button type="button" onClick={() => void save()} disabled={saving} className={ICON_ACTION} aria-label="Save as to-do">
        <ListChecks size={14} />
      </button>
    </Tooltip>
  );
}

import { memo } from "react";
import { useNotesOwner } from "../notesOwner";
import { NotesPage } from "./notes/NotesPage";
import { NotesShownContext } from "./notes/notesShown";

interface NotesViewProps {
  projectName: string;
  visible: boolean;
  // The page has the keyboard.
  focused?: boolean;
}

// Memoised: the tab stays mounted while hidden, under a pane that re-renders
// with every change to the project's tabs. A copy shows its original's notes,
// by the original's name, so the tabs of both read and write one list.
export const NotesView = memo(function NotesView({ projectName, visible, focused = false }: NotesViewProps) {
  const { owner, sharedWith } = useNotesOwner(projectName);
  return (
    <NotesShownContext.Provider value={visible}>
      <NotesPage key={owner} project={owner} tabProject={projectName} sharedWith={sharedWith} visible={visible} focused={focused} />
    </NotesShownContext.Provider>
  );
});

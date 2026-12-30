import type { notes } from "../../../bridge/models";
import { useAppStore } from "../../store/app";
import { displayNameForProjectName } from "../ProjectNameDisplay";
import type { Highlighter } from "./notesHighlight";
import { NotesDaySeparator } from "./NotesDaySeparator";
import { NotesSearchHit } from "./NotesSearchHit";

interface NotesSearchResultsProps {
  query: string;
  hits: notes.SearchHit[];
  // What the rest of the projects have, each hit with its `project`.
  others: notes.OtherHit[];
  pending: boolean;
  othersPending: boolean;
  error: unknown;
  highlighter: Highlighter;
  onPick: (hit: notes.SearchHit) => void;
  onPickOther: (hit: notes.OtherHit) => void;
}

const STATUS = "px-6 py-10 text-center text-[13px] text-[var(--text-muted)]";

// This project's notes first, as soon as they are found, then those of the
// other projects under them.
export function NotesSearchResults({
  query,
  hits,
  others,
  pending,
  othersPending,
  error,
  highlighter,
  onPick,
  onPickOther,
}: NotesSearchResultsProps) {
  const projects = useAppStore((s) => s.projects);
  const none = hits.length === 0 && others.length === 0;
  const searching = pending || (error == null && othersPending && none);
  return (
    <div className="-mx-3 min-h-0 flex-1 overflow-y-auto pb-3">
      {searching && <div className={STATUS}>Searching…</div>}
      {!pending && error != null && (
        <div className={`${STATUS} text-[var(--accent-red)]`}>{`Search failed: ${String(error)}`}</div>
      )}
      {!searching && error == null && none && <div className={STATUS}>No notes match “{query}”</div>}
      {hits.length > 0 && (
        <ul className="flex flex-col gap-0.5">
          {hits.map((hit) => (
            <NotesSearchHit key={hit.id} hit={hit} highlighter={highlighter} onPick={() => onPick(hit)} />
          ))}
        </ul>
      )}
      {!pending && others.length > 0 && (
        <>
          <div className="pt-2">
            <NotesDaySeparator label="In other projects" />
          </div>
          <ul className="flex flex-col gap-0.5">
            {others.map((hit) => (
              <NotesSearchHit
                key={hit.id}
                hit={hit}
                projectLabel={displayNameForProjectName(hit.project, projects)}
                highlighter={highlighter}
                onPick={() => onPickOther(hit)}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

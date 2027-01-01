import { plural } from "../projectArchive";
import { ChipFileLine } from "./ChipFileLine";
import type { DiffFile } from "./composerChips";

interface ComposerChipFilesProps {
  paths: string[];
  picked: ReadonlySet<string>;
  files: DiffFile[];
  busy: boolean;
  onToggle: (path: string) => void;
}

// Which files of a diff chip go along, each with the lines it adds to the prompt.
export function ComposerChipFiles({ paths, picked, files, busy, onToggle }: ComposerChipFilesProps) {
  const known = new Map(files.map((f) => [f.path, f]));
  return (
    <div className="flex max-h-[200px] flex-col gap-1 overflow-auto">
      {paths.map((path) => (
        <label key={path} className="flex items-center gap-2 font-mono text-[11.5px] text-[var(--text-secondary)]">
          <input type="checkbox" className="shrink-0" checked={picked.has(path)} disabled={busy} onChange={() => onToggle(path)} />
          <ChipFileLine path={path} file={known.get(path)} />
        </label>
      ))}
      <div className="text-[11px] text-[var(--text-muted)]">
        {picked.size} of {plural(paths.length, "file")} go along
      </div>
    </div>
  );
}

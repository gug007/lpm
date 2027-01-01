import { memo, useMemo, type ReactNode, type Ref } from "react";
import { DEFAULT_MONACO_FONT_SIZE } from "../../monaco-theme";
import { useSettingsStore } from "../../store/settings";
import { MonacoDiffPool } from "../review/MonacoDiffPool";
import type { MonacoDiffPoolHandle } from "../review/MonacoDiffPoolImpl";
import type { ReviewMode } from "../review/reviewSource";
import { buildMatchTree, type Item } from "./treeModel";
import type { ChangedFile } from "./useChangedFiles";

interface FilesAllChangesProps {
  projectRoot: string;
  files: readonly ChangedFile[];
  // The uncommitted files, or with "base" the branch's commits since `base`, or
  // the commits from there to `head`.
  mode?: ReviewMode;
  base?: string;
  head?: string;
  // Scrolls the stack to a file.
  ref?: Ref<MonacoDiffPoolHandle>;
  // Reader zoom as a factor of the configured editor font size.
  zoom: number;
  sideBySide: boolean;
  wordWrap: boolean;
  active: boolean;
  // The file at the top of the viewport as the stack is scrolled, so the rail
  // can follow along.
  onActiveFileChange: (path: string) => void;
  // What the commit review picked: the files left out dim.
  selected?: Set<string>;
  onDirtyPathsChange?: (paths: Set<string>) => void;
  onSplitFitsChange?: (fits: boolean) => void;
  // The project whose agents line comments go to, or the pull request whose
  // review they go with (pullNotesKey); none in the commit review.
  commentsFor?: string;
  // The files ticked off, the ones changed since, and ticking one.
  viewed?: ReadonlySet<string>;
  changedSinceViewed?: ReadonlySet<string>;
  onToggleViewed?: (path: string) => void;
  // The Files tab whose stack this is, to hold its edits across a remount.
  holdKey?: string;
  // What the stack starts with, above its first file.
  lead?: ReactNode;
}

// Every changed file as one scrolling stack of diffs. Memoized so the pane
// re-rendering for its rail (the scroll spy moves the selection) leaves the
// stack alone.
export const FilesAllChanges = memo(function FilesAllChanges({
  projectRoot,
  files,
  mode = "working",
  base = "",
  head,
  ref,
  zoom,
  sideBySide,
  wordWrap,
  active,
  onActiveFileChange,
  selected,
  onDirtyPathsChange,
  onSplitFitsChange,
  commentsFor,
  viewed,
  changedSinceViewed,
  onToggleViewed,
  holdKey,
  lead,
}: FilesAllChangesProps) {
  const baseFontSize = useSettingsStore((s) => s.editorFontSize) || DEFAULT_MONACO_FONT_SIZE;
  // Tree order — folders first, alphabetical — so the stack reads in the order
  // the rail lists it.
  const ordered = useMemo(() => {
    const byPath = new Map(files.map((f) => [f.path, f]));
    const items: Item[] = files.map((f) => ({ path: f.path, isDir: false }));
    return buildMatchTree(items)
      .filter((row) => !row.isDir)
      .map((row) => byPath.get(row.path) ?? { path: row.path, status: "modified" });
  }, [files]);

  return (
    <MonacoDiffPool
      ref={ref}
      projectRoot={projectRoot}
      files={ordered}
      mode={mode}
      baseBranch={base}
      head={head}
      fontSize={baseFontSize * zoom}
      sideBySide={sideBySide}
      wordWrap={wordWrap}
      active={active}
      selected={selected}
      onActiveFileChange={onActiveFileChange}
      onDirtyPathsChange={onDirtyPathsChange}
      onSplitFitsChange={onSplitFitsChange}
      commentsFor={commentsFor}
      viewed={viewed}
      changedSinceViewed={changedSinceViewed}
      onToggleViewed={onToggleViewed}
      holdKey={holdKey}
      lead={lead}
    />
  );
});

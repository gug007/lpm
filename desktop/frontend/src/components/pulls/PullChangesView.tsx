import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import type { PullChanges } from "../../pulls";
import { useSettingsStore } from "../../store/settings";
import { FilesAllChanges } from "../files/FilesAllChanges";
import { indexEntry, rankFiles } from "../files/filesFilter";
import { FilesRail } from "../files/FilesRail";
import { FilesTree } from "../files/FilesTree";
import { decorate } from "../files/gitDecorations";
import { buildMatchTree, type Item } from "../files/treeModel";
import type { MonacoDiffPoolHandle } from "../review/MonacoDiffPoolImpl";

interface PullChangesViewProps {
  projectRoot: string;
  changes: PullChanges;
  active: boolean;
  zoom: number;
  sideBySide: boolean;
  wordWrap: boolean;
  commentsFor: string;
  viewed: ReadonlySet<string>;
  changedSinceViewed: ReadonlySet<string>;
  onToggleViewed: (path: string) => void;
  onSplitFitsChange: (fits: boolean) => void;
  // What the stack starts with, above its first file.
  lead?: ReactNode;
}

const NO_PATHS: ReadonlySet<string> = new Set();
const NOTHING = () => {};

// The stack of diffs and, beside it, the files it goes through: one picked
// there scrolls the stack to it.
export function PullChangesView({
  projectRoot,
  changes,
  active,
  zoom,
  sideBySide,
  wordWrap,
  commentsFor,
  viewed,
  changedSinceViewed,
  onToggleViewed,
  onSplitFitsChange,
  lead,
}: PullChangesViewProps) {
  const { base, head, files } = changes;
  const side = useSettingsStore((s) => s.filesTreeSide ?? "right");
  const stackRef = useRef<MonacoDiffPoolHandle>(null);
  const [shownPath, setShownPath] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(NO_PATHS);
  const [query, setQuery] = useState("");
  const items = useMemo(() => files.map((f) => indexEntry(f.path, false)), [files]);
  const rows = useMemo(() => buildMatchTree(items, collapsed), [items, collapsed]);
  const decorations = useMemo(() => decorate(files), [files]);
  const listed = useMemo(() => ({ status: "ready" as const, files }), [files]);
  const ranked = useMemo(() => (query.trim() ? rankFiles(items, query) : null), [items, query]);

  const toggleDir = useCallback((path: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (!next.delete(path)) next.add(path);
      return next;
    });
  }, []);
  const activate = useCallback(
    (item: Item) => (item.isDir ? toggleDir(item.path) : stackRef.current?.scrollToFile(item.path)),
    [toggleDir],
  );

  const rail = (
    <FilesRail side={side}>
      <FilesTree
        rows={rows}
        rootListing={undefined}
        changes={listed}
        decorations={decorations}
        ignoredPaths={NO_PATHS}
        changesOnly
        allChanges
        selectedPath={shownPath}
        dirtyPaths={NO_PATHS}
        query={query}
        onQueryChange={setQuery}
        results={ranked?.entries ?? null}
        resultsTotal={ranked?.total}
        cursorRequest={null}
        filterFocusRequest={0}
        viewed={viewed}
        onActivate={activate}
        onToggleDir={toggleDir}
        onRowMenu={NOTHING}
      />
    </FilesRail>
  );

  return (
    <div className="flex h-full min-h-0">
      {side === "left" && rail}
      <div className="min-w-0 flex-1">
        <FilesAllChanges
          ref={stackRef}
          projectRoot={projectRoot}
          files={files}
          mode="base"
          base={base}
          head={head}
          zoom={zoom}
          sideBySide={sideBySide}
          wordWrap={wordWrap}
          active={active}
          onActiveFileChange={setShownPath}
          commentsFor={commentsFor}
          viewed={viewed}
          changedSinceViewed={changedSinceViewed}
          onToggleViewed={onToggleViewed}
          onSplitFitsChange={onSplitFitsChange}
          lead={lead}
        />
      </div>
      {side === "right" && rail}
    </div>
  );
}

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useContentZoom } from "../../hooks/useContentZoom";
import { useHostFile } from "../useHostFile";
import { basename, joinAbs } from "../../path";
import { stripMarker } from "../../peer/markers";
import type { RailView } from "../../store/filesView";
import { useAppStore } from "../../store/app";
import { useSettingsStore } from "../../store/settings";
import { DiffConflictBanner } from "../review/DiffConflictBanner";
import type { MonacoDiffPoolHandle } from "../review/MonacoDiffPoolImpl";
import { ReviewCommentsBar } from "../review/ReviewCommentsBar";
import { canDownload, downloadFile } from "./downloadFile";
import { copyAbsolutePath, copyText, revealInFinder } from "./fileActions";
import { FilesAllChanges } from "./FilesAllChanges";
import { FilesAllCommitted } from "./FilesAllCommitted";
import { FilesDiscardDialog } from "./FilesDiscardDialog";
import { headImages } from "./headImages";
import { FilesEditor, type FileJump } from "./FilesEditor";
import { FilesHeader } from "./FilesHeader";
import { FilesRail } from "./FilesRail";
import type { RowTarget } from "./FilesRow";
import { FilesRowMenu } from "./FilesRowMenu";
import { FilesUploadDialog } from "./FilesUploadDialog";
import { underIgnored } from "./gitDecorations";
import { FilesTree, type ActivateOptions, type CursorRequest } from "./FilesTree";
import type { IndexEntry } from "./filesFilter";
import { FilesConflictCompare } from "./FilesConflictCompare";
import { FilesContentSearch } from "./FilesContentSearch";
import { FilesSearch } from "./FilesSearch";
import { FilesViewSwitch } from "./FilesViewSwitch";
import { ReviewScopeSwitch } from "./ReviewScopeSwitch";
import { FilesReviewStack } from "./FilesReviewStack";
import { selectedText } from "./editorSelection";
import { matchKey, type LineMatch } from "./fileSearch";
import {
  adjacentFile,
  ancestorsOf,
  buildMatchTree,
  flattenTree,
  ignoredPathsOf,
  type Item,
} from "./treeModel";
import { useChangesView } from "./useChangesView";
import { useCommitReview, type CommitReview } from "./useCommitReview";
import { useConflictCompare } from "./useConflictCompare";
import { useDirListings } from "./useDirListings";
import { reviewScopeCounts } from "./reviewScopeCounts";
import { useEditorFind } from "./useEditorFind";
import { useFileBuffer } from "./useFileBuffer";
import { useFileIndex } from "./useFileIndex";
import { useFileView } from "./useFileView";
import { useFileWrap } from "./useFileWrap";
import { useFilesPaneRequests } from "./useFilesPaneRequests";
import { useOpenFileRequest } from "./useOpenFileRequest";
import { useFilesChords } from "./useFilesChords";
import { CHANGES_ZOOM_KEY } from "./useDiffLayout";
import { useFilesSearch } from "./useFilesSearch";
import { useRankedFiles } from "./useRankedFiles";
import { canUpload, useFileUploads } from "./useFileUploads";
import { useTabEdits } from "./useTabEdits";
import { useTreeEdits } from "./useTreeEdits";
import { useTreeExpansion } from "./useTreeExpansion";
import { useTypedPathRow } from "./useTypedPathRow";
import { FilesStart } from "./FilesStart";
import { useSelectedLineCounts } from "../../hooks/useSelectedLineCounts";
import type { ChangedFile } from "./useChangedFiles";

const NO_ITEMS: IndexEntry[] = [];
const NO_CHANGES: ChangedFile[] = [];
const NO_SELECTION: ReadonlySet<string> = new Set();
// A read-only scope always shows its stack.
const KEEP_STACK = () => {};

interface FilesPaneProps {
  tabId: string;
  paneId: string;
  projectRoot: string;
  projectName: string;
  active: boolean;
  // The pane owns keyboard focus: the tab's chords fire only then.
  focused: boolean;
  // Set when the pane is the commit dialog's review instead of a tab.
  review?: CommitReview;
  // How many files hold unsaved edits, so a dialog can confirm dropping them.
  onDirtyChange?: (count: number) => void;
}

// The Files tab (`kind: "files"`, like the review and toolkit tabs): the
// project tree on the right, one file in an editor on the left. Keyed by the
// project root where it is rendered, so every piece of state is per root.
export function FilesPane({
  tabId,
  paneId,
  projectRoot,
  projectName,
  active,
  focused,
  review,
  onDirtyChange,
}: FilesPaneProps) {
  const treeSide = useSettingsStore((s) => s.filesTreeSide ?? "right");
  const updateSettings = useSettingsStore((s) => s.update);
  const { listings, load, ensure, forget } = useDirListings(projectRoot, active);
  const buffer = useFileBuffer(projectRoot, active, review ? undefined : tabId);
  const { open: openBuffer } = buffer;
  const [query, setQuery] = useState("");
  const filtering = query.trim() !== "";
  // Git status colours the tree; the git view swaps the folder tree for the
  // uncommitted files under their folders, and the filter then ranks those
  // instead of the project index.
  const selectedPath = buffer.file?.path ?? null;
  const git = useChangesView(projectRoot, selectedPath, active, !!review, review ? undefined : tabId);
  const { changesOnly, decorations, showAllChanges, showChangesOnly } = git;
  const { expanded, collapsed, expandDirs, uncollapse, toggleDir } = useTreeExpansion(changesOnly, {
    load,
    ensure,
    forget,
  });
  const fileView = useFileView(selectedPath, git.diff, active && focused);
  const { showSource } = fileView;
  const fileWrap = useFileWrap(buffer.file, fileView.view, !!git.diff.diff?.deleted);
  const compare = useConflictCompare(buffer.conflict, buffer.value);
  const images = useMemo(
    () => headImages(projectRoot, git.files, selectedPath, fileView.view),
    [projectRoot, git.files, selectedPath, fileView.view],
  );
  const commit = useCommitReview(git.files, buffer.dirtyPaths, review, onDirtyChange);
  const rootRef = useRef<HTMLDivElement>(null);
  const search = useFilesSearch(projectRoot, active);
  const { show: showSearch, hide: hideSearch } = search;
  const searching = search.open && !review;
  const railView: RailView = searching ? "search" : changesOnly ? "changes" : "files";
  const showRailView = (view: RailView) => {
    if (view === "search") return showSearch();
    hideSearch();
    git.showChangesOnly(view === "changes");
  };
  const seedSearch = useCallback(() => showSearch(selectedText(rootRef.current)), [showSearch]);
  const filterAll = useCallback(
    (words: string) => {
      if (!review) showChangesOnly(false);
      setQuery(words);
    },
    [review, showChangesOnly],
  );
  const { treeOpen, showTree, focusFilter, filterFocusRequest } = useFilesPaneRequests(tabId, paneId, git, {
    view: railView,
    onSearch: seedSearch,
    onLeaveSearch: hideSearch,
    onFilter: filterAll,
  });
  // Where a search hit put the editor's cursor.
  const [jump, setJump] = useState<FileJump | null>(null);
  const { setWanted: setDiffWanted } = git.diff;
  // The stack of diffs zooms on its own; the shortcuts are taken only while it
  // is the focused pane's view, so ⌘+ elsewhere still sizes the terminal.
  const stackShown = git.allChanges || git.readOnlyScope;
  const zoom = useContentZoom(active && focused && stackShown, CHANGES_ZOOM_KEY);
  // A file picked in a read-only scope scrolls its stack there.
  const reviewStackRef = useRef<MonacoDiffPoolHandle>(null);
  const changesStackRef = useRef<MonacoDiffPoolHandle>(null);
  const [reviewStackPath, setReviewStackPath] = useState<string | null>(null);
  const index = useFileIndex(projectRoot, filtering && !changesOnly, active);
  const { ranked, place } = useRankedFiles(filtering ? (changesOnly ? git.items : index) : null, query);
  // Apart, so a folder listing refreshing under the git view leaves its rows be.
  const changeRows = useMemo(() => buildMatchTree(git.items ?? NO_ITEMS, collapsed), [git.items, collapsed]);
  const folderRows = useMemo(() => flattenTree(listings, expanded), [listings, expanded]);
  const rows = changesOnly ? changeRows : folderRows;
  const startShown = !buffer.file && !git.allChanges && git.files.length > 0;
  const allCommitted =
    railView === "changes" &&
    !git.readOnlyScope &&
    !buffer.file &&
    git.changes.status === "ready" &&
    git.files.length === 0;
  const startLines = useSelectedLineCounts(projectRoot, startShown ? git.files : NO_CHANGES, NO_SELECTION).byPath;
  const ignoredPaths = useMemo(() => ignoredPathsOf(listings), [listings]);
  // Which file the diff stack is scrolled to, so the rail follows the reading.
  const [stackPath, setStackPath] = useState<string | null>(null);
  const [cursorRequest, setCursorRequest] = useState<CursorRequest | null>(null);
  const [menu, setMenu] = useState<RowTarget | null>(null);
  const downloads = useAppStore((s) => canDownload(s.projects.find((p) => p.name === projectName)));
  const takesUploads = useAppStore((s) => !review && canUpload(s.projects.find((p) => p.name === projectName)));
  const [splitFits, setSplitFits] = useState(true);
  const shownRef = useRef(buffer.file);
  shownRef.current = buffer.file;
  const cursorRef = useRef<Item | null>(null);
  const onCursorChange = useCallback((item: Item | null) => {
    cursorRef.current = item;
  }, []);
  const editorFocusPending = useRef(false);

  // A file opened from the git view opens as its diff; one opened at a
  // search hit, as its source.
  const openFile = useCallback(
    (path: string, asSource = false) => {
      void openBuffer(path);
      setJump(null);
      setDiffWanted(changesOnly && !asSource);
      showSource(asSource ? path : null);
      showAllChanges(false);
      expandDirs(ancestorsOf(path));
      uncollapse(ancestorsOf(path));
    },
    [openBuffer, changesOnly, setDiffWanted, showSource, showAllChanges, expandDirs, uncollapse],
  );

  useTabEdits({
    tabId: review ? undefined : tabId,
    root: projectRoot,
    projectName,
    active,
    buffer,
    git,
    stackDirty: commit.stackDirty,
    stackRef: changesStackRef,
    openFile,
  });

  const editorFind = useEditorFind(selectedPath, active && focused && !stackShown && !searching);

  const findOpenFile = () => {
    if (!selectedPath) return;
    filterAll(basename(selectedPath));
    focusFilter();
  };

  // The match comes selected; only Enter moves on to the editor.
  const openMatch = useCallback(
    (path: string, match: LineMatch, focus: boolean) => {
      openFile(path, true);
      setJump({ path, line: match.line, col: match.col, endCol: match.col + match.len, focus });
    },
    [openFile],
  );

  const openChange = useCallback(
    (path: string) => {
      openFile(path);
      setDiffWanted(true);
    },
    [openFile, setDiffWanted],
  );

  // A diff editor has two inputs; the editable one comes last. A preview has
  // none and takes the focus itself, so keys scroll it.
  const focusEditor = useCallback(() => {
    const inputs = rootRef.current?.querySelectorAll<HTMLElement>(
      ".monaco-editor textarea.inputarea, [data-files-preview]",
    );
    inputs?.[inputs.length - 1]?.focus();
  }, []);

  // The editor for a file that had to load mounts in the same commit the
  // loaded file lands, so it can take focus here.
  useEffect(() => {
    if (!editorFocusPending.current || !buffer.file || buffer.file.loading) return;
    editorFocusPending.current = false;
    focusEditor();
  }, [buffer.file, focusEditor]);

  const focusTree = useCallback(() => {
    showTree(true);
    if (searching) return showSearch();
    setCursorRequest((prev) => ({
      path: shownRef.current?.path ?? "",
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, [showTree, searching, showSearch]);

  // Esc with nothing left for Monaco to cancel hands focus back to the tree.
  const onRootKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Escape") return;
    if (!(e.target instanceof Element)) return;
    if (!e.target.closest(".monaco-editor, [data-files-preview]")) return;
    e.preventDefault();
    e.stopPropagation();
    focusTree();
  };

  // A breadcrumb or filter hit names a folder: open the tree on it.
  const revealDir = useCallback(
    (dir: string) => {
      setQuery("");
      showTree(true);
      const dirs = dir ? [...ancestorsOf(dir), dir] : [];
      if (changesOnly) uncollapse(dirs);
      else expandDirs(dirs);
      setCursorRequest((prev) => ({ path: dir, seq: (prev?.seq ?? 0) + 1 }));
    },
    [showTree, changesOnly, uncollapse, expandDirs],
  );

  const openAt = useCallback(
    (path: string, line: number, col: number, focus: boolean) => {
      openFile(path, line > 0);
      if (line > 0) setJump({ path, line, col, focus });
      if (!focus) return;
      const shown = shownRef.current;
      if (shown?.path === path && !shown.loading) focusEditor();
      else editorFocusPending.current = true;
    },
    [openFile, focusEditor],
  );

  // Asked for by name from elsewhere, so it opens as itself even where the rail
  // showed the changes.
  const openAsked = useCallback(
    (path: string, line: number, col: number) => {
      showChangesOnly(false);
      hideSearch();
      openAt(path, line, col, true);
      setDiffWanted(false);
    },
    [showChangesOnly, hideSearch, openAt, setDiffWanted],
  );
  useOpenFileRequest(paneId, openAsked);

  // One rule for every list and menu: a file opens; a folder is revealed
  // while filtering and toggled otherwise.
  const activate = useCallback(
    (item: Item, opts?: ActivateOptions) => {
      if (git.readOnlyScope && !item.isDir) {
        reviewStackRef.current?.scrollToFile(item.path);
        return;
      }
      if (item.isDir) {
        if (filtering) revealDir(item.path);
        else toggleDir(item.path);
        return;
      }
      openAt(item.path, filtering ? (place?.line ?? 0) : 0, place?.col ?? 1, !!opts?.focusEditor);
    },
    [git.readOnlyScope, filtering, place, openAt, revealDir, toggleDir],
  );

  const typed = useTypedPathRow({
    root: projectRoot,
    query: place?.name ?? query,
    place,
    onQuery: setQuery,
    enabled: !changesOnly && !review,
    hasMatches: !!ranked && ranked.total > 0,
    holdsQuery: !!ranked?.entries[0]?.lower.includes((place?.name ?? query.trim()).toLowerCase()),
    onActivate: activate,
  });
  const absPath = selectedPath ? joinAbs(projectRoot, selectedPath) : null;
  const host = useHostFile(projectRoot, projectRoot, selectedPath ?? "");
  const edits = useTreeEdits({
    root: projectRoot,
    projectName,
    listings,
    load,
    expandDirs,
    setQuery,
    showChangesOnly: git.showChangesOnly,
    openFile,
    selectedPath,
    dirtyPaths: buffer.dirtyPaths,
  });

  const uploads = useFileUploads({ root: projectRoot, load, expandDirs });

  const stepFile = useCallback(
    (delta: 1 | -1) => {
      const next = adjacentFile(filtering ? (ranked?.entries ?? []) : rows, selectedPath, delta);
      if (next) openFile(next);
    },
    [filtering, ranked, rows, selectedPath, openFile],
  );

  // The path chords act on the tree cursor while the list has focus, else on
  // the open file; Reveal falls back to the project folder.
  const chordPath = () => cursorRef.current?.path ?? selectedPath;
  useFilesChords(active && focused, {
    save: () => void buffer.save(),
    togglePreview: fileView.togglePreview,
    nextFile: () => stepFile(1),
    prevFile: () => stepFile(-1),
    reveal: () => {
      const path = chordPath();
      void revealInFinder(path ? joinAbs(projectRoot, path) : projectRoot, !!host && !!path?.startsWith("/"));
    },
    copyPath: () => {
      const path = chordPath();
      if (path) void copyAbsolutePath(joinAbs(projectRoot, path));
    },
    copyRelativePath: () => {
      const path = chordPath();
      if (path) void copyText(stripMarker(path));
    },
  }, rootRef);

  const rail = treeOpen && (
    <FilesRail side={treeSide}>
      {!review && (
        <FilesViewSwitch
          view={railView}
          count={git.changes.status === "ready" ? git.changes.files.length : null}
          onChange={showRailView}
        />
      )}
      {!review && railView === "changes" && (
        <ReviewScopeSwitch
          scope={git.scope}
          uncommitted={git.changes.status === "ready" ? git.changes.files.length : null}
          turn={git.turn}
          branch={git.branch}
          viewed={git.ticks.viewed.size}
          files={git.railChanges.status === "ready" ? git.railChanges.files.length : 0}
          onChange={git.showScope}
        />
      )}
      {searching ? (
        <FilesSearch
          search={search}
          openedKey={jump ? matchKey(jump.path, jump) : null}
          onOpen={openMatch}
          unsaved={buffer.dirtyPaths}
        />
      ) : (
        <FilesTree
          rows={rows}
          rootListing={listings.get("")}
          changes={git.railChanges}
          decorations={decorations}
          ignoredPaths={ignoredPaths}
          changesOnly={changesOnly}
          allChanges={stackShown}
          onAllChangesChange={git.readOnlyScope ? KEEP_STACK : showAllChanges}
          selectedPath={git.readOnlyScope ? reviewStackPath : git.allChanges ? stackPath : selectedPath}
          dirtyPaths={commit.dirtyPaths}
          query={query}
          onQueryChange={setQuery}
          results={ranked?.entries ?? null}
          resultsTotal={ranked?.total}
          openLine={git.readOnlyScope ? 0 : place?.line}
          noMatches={
            review ? undefined : (
              <FilesContentSearch query={query} headline={typed.headline} onSearch={showSearch} />
            )
          }
          pathRow={typed.row}
          onEnter={typed.onEnter}
          folder={typed.folder}
          cursorRequest={cursorRequest}
          filterFocusRequest={filterFocusRequest}
          onActivate={activate}
          onToggleDir={toggleDir}
          onRowMenu={setMenu}
          onDiscard={git.readOnlyScope ? undefined : git.discard.request}
          viewed={review || !changesOnly ? undefined : git.ticks.viewed}
          checks={commit.checks}
          onCheck={commit.onCheck}
          onCursorChange={onCursorChange}
          edits={review ? undefined : edits}
          uploads={takesUploads ? uploads : undefined}
        />
      )}
    </FilesRail>
  );

  return (
    <div
      ref={rootRef}
      onKeyDown={onRootKeyDown}
      className="flex h-full min-h-0 flex-col bg-[var(--bg-primary)]"
    >
      <FilesHeader
        rootName={basename(projectRoot) || projectName}
        path={selectedPath}
        absPath={absPath}
        status={git.status}
        view={fileView.view}
        viewOptions={fileView.options}
        onView={fileView.select}
        ticks={!review && changesOnly && git.diff.diff ? git.workingTicks : undefined}
        allChanges={stackShown}
        allChangesLabel={git.stack?.label}
        zoom={stackShown ? zoom : fileView.previewing ? fileView.zoom : null}
        sideBySide={git.sideBySide}
        canSplit={splitFits}
        onSideBySide={git.showSideBySide}
        wordWrap={git.wordWrap}
        onWordWrap={git.showWordWrap}
        fileWrap={fileWrap}
        noFileLabel={allCommitted ? "Changes" : undefined}
        dirty={buffer.draft !== null}
        saving={buffer.saving}
        readOnly={buffer.readOnly}
        treeOpen={treeOpen}
        treeSide={treeSide}
        onSave={() => void buffer.save()}
        onRevealDir={revealDir}
        onToggleTree={() => showTree(!treeOpen)}
        onTreeSide={(side) => void updateSettings({ filesTreeSide: side })}
        onClose={review?.onClose}
      />
      {buffer.conflict && (
        <DiffConflictBanner
          path={buffer.conflict.path}
          onOverwrite={() => void buffer.resolveConflict("overwrite")}
          onUseTheirs={() => void buffer.resolveConflict("theirs")}
          onDismiss={() => void buffer.resolveConflict("dismiss")}
          compare={compare}
        />
      )}
      <div className="flex min-h-0 flex-1">
        {treeSide === "left" && rail}
        <div ref={zoom.surfaceRef} className="relative min-w-0 flex-1">
          {git.stackMounted && (
            <div className={git.allChanges && !git.readOnlyScope ? "h-full" : "hidden"}>
              <FilesAllChanges
                ref={changesStackRef}
                projectRoot={projectRoot}
                files={git.files}
                zoom={zoom.zoom}
                sideBySide={git.sideBySide}
                wordWrap={git.wordWrap}
                active={active && git.allChanges}
                onActiveFileChange={setStackPath}
                selected={review?.selected}
                onDirtyPathsChange={commit.onStackDirty}
                onSplitFitsChange={setSplitFits}
                commentsFor={review ? undefined : projectName}
                viewed={review ? undefined : git.workingTicks.viewed}
                changedSinceViewed={git.workingTicks.changed}
                onToggleViewed={review ? undefined : git.workingTicks.toggle}
                holdKey={review ? undefined : tabId}
              />
            </div>
          )}
          {git.readOnlyScope && (
            <FilesReviewStack
              ref={reviewStackRef}
              projectRoot={projectRoot}
              projectName={projectName}
              git={git}
              zoom={zoom.zoom}
              active={active}
              onActiveFileChange={setReviewStackPath}
              onSplitFitsChange={setSplitFits}
            />
          )}
          {startShown && !git.readOnlyScope && (
            <FilesStart
              files={git.files}
              lineCounts={startLines}
              onOpen={openChange}
              onReviewAll={() => {
                git.showChangesOnly(true);
                showAllChanges(true);
              }}
            />
          )}
          {allCommitted && (
            <FilesAllCommitted
              counts={reviewScopeCounts(git.scope, git.turn, git.branch)}
              onShow={git.showScope}
            />
          )}
          {compare.on && !stackShown && (
            <FilesConflictCompare
              path={selectedPath ?? ""}
              theirs={compare.theirs}
              mine={buffer.value}
              wordWrap={fileWrap.on}
            />
          )}
          {!git.allChanges && !startShown && !allCommitted && !git.readOnlyScope && (
            <div className={compare.on ? "hidden" : "h-full"}>
              <FilesEditor
                focused={active && focused}
                file={buffer.file}
                value={buffer.value}
                absPath={absPath ?? ""}
                host={host?.file ?? null}
                diff={git.diff.diff}
                images={images}
                markdown={
                  fileView.previewing
                    ? {
                        zoom: fileView.zoom,
                        projectRoot,
                        onOpenFile: openFile,
                        listening: active && focused && !stackShown,
                        onLeaveFind: editorFind.onLeaveFind,
                      }
                    : null
                }
                onChange={buffer.setDraft}
                onSave={() => void buffer.save()}
                wordWrap={fileWrap.on}
                onFind={findOpenFile}
                onEditorReady={editorFind.onReady}
                onClose={buffer.close}
                jump={jump}
              />
            </div>
          )}
          {!review && stackShown && <ReviewCommentsBar project={projectName} />}
        </div>
        {treeSide === "right" && rail}
      </div>
      {menu && (
        <FilesRowMenu
          target={menu}
          absPath={joinAbs(projectRoot, menu.path)}
          projectName={projectName}
          onOpen={() => activate(menu)}
          onSearch={review ? undefined : () => search.showIn(menu.path)}
          edits={review ? undefined : edits}
          onDiscard={decorations.has(menu.path) && !git.readOnlyScope ? () => git.discard.request(menu) : undefined}
          onDownload={downloads && !menu.isDir ? () => void downloadFile(projectRoot, menu.path) : undefined}
          onUpload={takesUploads && menu.isDir ? () => uploads.pick(menu.path) : undefined}
          ignored={underIgnored(menu.path, ignoredPaths)}
          onClose={() => setMenu(null)}
        />
      )}
      <FilesUploadDialog
        question={uploads.question}
        rootName={basename(projectRoot) || projectName}
        onAnswer={uploads.answer}
      />
      <FilesDiscardDialog
        target={git.discard.target}
        busy={git.discard.busy}
        onCancel={git.discard.cancel}
        onConfirm={() => void git.discard.confirm()}
        zIndexClassName={review?.dialogZIndexClassName}
      />
    </div>
  );
}

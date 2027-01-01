import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type * as monacoNs from "monaco-editor";
import { toast } from "../../notifications/toast";
import type { SaveResult } from "../../store/unsavedEdits";
import { WriteFileIfUnchanged } from "../../../bridge/commands";
import { main } from "../../../bridge/models";
import { joinAbs } from "../../path";
import { setupMonaco } from "../../monaco-setup";
import {
  MONACO_FONT_FAMILY,
  currentMonacoTheme,
  defineMonacoThemes,
  observeMonacoTheme,
} from "../../monaco-theme";
import { useGitChanged } from "../../hooks/useGitChanged";
import { LayersIcon } from "../icons";
import { READ_HEAVY_DIFF_OPTIONS, wrapOptions } from "./diffEditorOptions";
import { SPLIT_MIN_WIDTH, splitFits } from "./diffSplit";
import {
  REVIEW_SOURCES,
  isPathEditable,
  makeDiffModels,
  type DiffModels,
  type FileDiffRequest,
  type FileDiffResult,
  type ReviewMode,
} from "./reviewSource";
import { isSourceImage } from "../fileMedia";
import { isChangedImage } from "./changedImage";
import { DiffPoolRow, type ConflictResolution } from "./DiffPoolRow";
import { createDiffRowsStore, DEFAULT_SLOT_HEIGHT, type DiffRowState } from "./diffPoolRows";
import { createDiffFailures } from "./diffFailures";
import { attachLineComments } from "./diffLineComments";
import { disposeDiffEditor } from "./disposeDiffEditor";
import { syncModelText } from "./modelText";
import { anchoredTop, captureRowsAnchor, type RowsAnchor } from "./rowsAnchor";
import { editorWindow, type EditorWindow } from "./editorWindow";
import { entriesToEvict } from "./entryEviction";
import { onFindWidgetShown, pinFindWidget } from "./findWidgetPin";
import { anchorLine, type LineAnchor } from "./lineAnchor";
import { followCaret } from "./followCaret";
import { panSidewaysOnWheel } from "./sidewaysWheel";
import { StackLayout } from "./stackLayout";
import { heldRowsAnchor, useHeldStack } from "./useHeldStack";
import { onlyWhitespaceChanged, useDiffWhitespace } from "./diffWhitespace";
import { showWholeFileChange, wholeFileChange } from "./wholeFileChange";

type Monaco = typeof monacoNs;
type ChangedFile = main.ChangedFile;

// One persistent entry per changed file. Models outlive the editor that renders
// them — recycling an editor away from a file leaves its buffer (and any unsaved
// edits) intact in the model, so scrolling back restores the edit exactly.
type Entry = {
  models: DiffModels | null;
  fetched: boolean;
  binary: boolean;
  tooLarge: boolean;
  editable: boolean;
  diskBaseline: string;
  original: string;
  cleanVersionId: number;
  viewState: monacoNs.editor.IDiffEditorViewState | null;
  // The file may have changed on disk while no editor showed it: checked
  // against disk again when an editor next attaches.
  stale: boolean;
};

// A reusable editor instance. We keep a small fixed pool of these and move each
// host into the body of whichever file it is assigned to, swapping models instead
// of creating/disposing editors as the user scrolls.
type Slot = {
  host: HTMLDivElement;
  editor: monacoNs.editor.IStandaloneDiffEditor;
  // Ours to dispose: Monaco never disposes a view model it builds from bare
  // models, so a parked file's diff would run on, uncancelled.
  viewModel: monacoNs.editor.IDiffEditorViewModel | null;
  path: string | null;
  token: number;
  subs: monacoNs.IDisposable[];
  // False until the editor has computed its diff and collapsed unchanged regions
  // off-screen; the frame shows its placeholder until then, so the user never
  // sees the tall→collapse staging — only the finished diff appears in place.
  revealed: boolean;
  // Set when the pool is torn down. In-flight async (a mid-fetch attach, a
  // StrictMode remount) checks this before touching the editor, which Monaco
  // would otherwise throw "InstantiationService has been disposed" on.
  disposed: boolean;
  // Once revealed: the diff's full height, the part of it the editor draws
  // (editorWindow), where the file's body starts below its frame's top, and
  // the height of the file's sticky header.
  full: number;
  win: EditorWindow | null;
  bodyOffset: number;
  headerHeight: number;
  // Set while the pool moves the editor's scroll itself.
  placing: boolean;
  // The line on screen held in place while a change from disk settles in.
  anchor: LineAnchor | null;
  anchorUntil: number;
};

// How long a line stays held after a change from disk: the diff of the new
// text and its folded regions land a few relayouts later.
const ANCHOR_HOLD_MS = 1500;

const contentHeight = (editor: monacoNs.editor.IStandaloneDiffEditor) =>
  Math.max(40, editor.getOriginalEditor().getContentHeight(), editor.getModifiedEditor().getContentHeight());

const NOTHING = () => {};
const POOL_SIZE = 10;
// Rows this close to the viewport get an editor...
const ASSIGN_MARGIN_PX = 500;
// ...and rows this close are mounted at all. Wider than the assignment margin,
// so a row with an editor is always in the DOM.
const MOUNT_MARGIN_PX = 900;
// A row's header and border, for rows that have never been measured.
const ROW_CHROME_PX = 34;

function mountRange(layout: StackLayout, top: number, height: number) {
  const range = layout.range(top - MOUNT_MARGIN_PX, top + height + MOUNT_MARGIN_PX);
  return range ? { first: range[0], last: range[1] } : { first: 0, last: -1 };
}
// A scroll that carries more than a viewport in this window is a fling: frames
// passing by are left as placeholders, since each editor assigned mid-fling
// would queue a diff in the worker that lands long after the frame has gone,
// delaying the diffs of wherever the fling stops.
const FLING_WINDOW_MS = 150;
// No scroll event for this long means the scrolling has stopped.
const FLING_SETTLE_MS = 150;
const FLING_RECHECK_MS = 100;
// Reveal once the editor stops resizing for this long (hideUnchangedRegions
// collapses in several passes, so we wait for quiet, not the first event)...
const REVEAL_QUIET_MS = 70;
// ...but never wait longer than this once the diff is in, so a never-quiet file
// still reveals.
const REVEAL_MAX_MS = 500;
// A diff that never arrives (a worker failure) reveals the editor as is, so a
// frame can't stay a placeholder forever.
const REVEAL_FALLBACK_MS = 5000;

export interface MonacoDiffPoolHandle {
  scrollToFile: (path: string) => void;
  // Saves its unsaved edit, in view or not, and says nothing when it lands.
  saveFile: (path: string) => Promise<SaveResult>;
}

interface MonacoDiffPoolProps {
  projectRoot: string;
  files: ChangedFile[];
  mode: ReviewMode;
  baseBranch: string;
  // The commit "base" reads up to, in place of HEAD.
  head?: string;
  fontSize: number;
  // When false, non-added files render as a single-column inline diff. Added
  // files ignore this and always use the true-inline rendering (see attachSlot).
  sideBySide?: boolean;
  wordWrap?: boolean;
  active: boolean;
  // Reports the file occupying the top of the viewport as the user scrolls, so
  // the changes tree can highlight whatever they're reading.
  onActiveFileChange?: (path: string) => void;
  // When given, files not in the set dim and show "(excluded)" (commit flow).
  selected?: Set<string>;
  // Reports which paths have unsaved edits, so a host's file tree can badge them
  // and warn before discarding them (e.g. the commit modal on close).
  onDirtyPathsChange?: (paths: Set<string>) => void;
  // Whether the stack is wide enough for Split; narrower, Monaco shows it inline.
  onSplitFitsChange?: (fits: boolean) => void;
  // The project whose line comments the diffs take, for its agent.
  commentsFor?: string;
  // The files ticked off, which fold away, and the ones that changed since they
  // were. Files can be ticked only with `onToggleViewed`.
  viewed?: ReadonlySet<string>;
  changedSinceViewed?: ReadonlySet<string>;
  onToggleViewed?: (path: string) => void;
  // Holds unsaved edits and the reading position under this key (the Files
  // tab), so a remount of the stack picks them back up.
  holdKey?: string;
  // What the stack starts with, above its first file, and scrolls away with.
  lead?: ReactNode;
}

export const MonacoDiffPool = forwardRef<MonacoDiffPoolHandle, MonacoDiffPoolProps>(
  function MonacoDiffPool(
    {
      projectRoot,
      files,
      mode,
      baseBranch,
      head,
      fontSize,
      sideBySide = true,
      wordWrap = false,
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
    },
    ref,
  ) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const holdingRef = useRef<HTMLDivElement>(null);
    const leadRef = useRef<HTMLDivElement>(null);
    const frameBodyRef = useRef<Map<string, HTMLDivElement>>(new Map());
    const frameRef = useRef<Map<string, HTMLDivElement>>(new Map());
    const frameObserverRef = useRef<ResizeObserver | null>(null);
    // Where every row sits, from measured heights. Only rows near the viewport
    // are mounted, so nothing else can say; and it answers without reading the
    // DOM, so no scroll frame forces a layout.
    const layoutRef = useRef(new StackLayout(DEFAULT_SLOT_HEIGHT + ROW_CHROME_PX));
    const layoutFilesRef = useRef<ChangedFile[] | null>(null);
    // The row the viewport top sat in when the file list last changed, and how
    // far into it, so rows arriving or leaving above don't shove the reading.
    const rowsAnchorRef = useRef<RowsAnchor | null>(null);
    const layoutDirtyRef = useRef(true);
    const scrollTopRef = useRef(0);
    const frameRafRef = useRef<number | null>(null);
    const sampleVelocityRef = useRef(false);
    // Where the stack's own last scroll move left it: the scroll event that
    // move fires is not the user's. A move that changes nothing fires none, and
    // a user scroll landing in the same frame ends elsewhere, so neither can
    // swallow the user's next scroll.
    const ownScrollTopRef = useRef<number | null>(null);
    // Scrolled all the way down: the end stays in view as the last rows measure
    // in, or a jump to the end would land short of the last file.
    const atEndRef = useRef(false);
    const monacoRef = useRef<Monaco | null>(null);
    // True only while the pool mount effect is live. Guards lazy slot creation so
    // a torn-down (StrictMode remount) instance can never build editors.
    const poolLiveRef = useRef(false);
    const slotsRef = useRef<Slot[]>([]);
    const entriesRef = useRef<Map<string, Entry>>(new Map());
    // Shared in-flight fetch per path so a batch fetch and a stray single-file
    // fetch for the same file never both build an entry.
    const inflightRef = useRef<Map<string, Promise<Entry | null>>>(new Map());
    const suppressRef = useRef(false);
    const savingRef = useRef<Set<string>>(new Set());
    const pendingLayoutRef = useRef<Set<Slot>>(new Set());
    const layoutRafRef = useRef<number | null>(null);
    const suppressAnchorRef = useRef(false);
    const scrollSuppressTimerRef = useRef<number | null>(null);
    const lastActiveRef = useRef<string | null>(null);
    // The scroller's inner size, kept by its ResizeObserver. Every frame body
    // spans its width, so editors lay out from this number instead of reading
    // clientWidth right after a DOM write, which would force a layout each time.
    const viewportRef = useRef({ width: 0, height: 0 });
    // Scroll velocity, sampled per frame while scrolling, and the time of the
    // last scroll event, which says whether the scrolling has stopped.
    const scrollSampleRef = useRef({ t: 0, y: 0, v: 0 });
    const moveScroll = (c: HTMLElement, top: number) => {
      const before = c.scrollTop;
      c.scrollTop = top;
      ownScrollTopRef.current = c.scrollTop === before ? null : c.scrollTop;
      scrollTopRef.current = c.scrollTop;
      scrollSampleRef.current.y = c.scrollTop;
    };
    const lastScrollEventRef = useRef(0);
    const deferredSyncRef = useRef<number | null>(null);
    const syncRef = useRef<() => void>(() => {});
    const activeRef = useRef(active);
    // Latest fontSize, read at lazy slot creation so a slot born after a font-size
    // change starts at the current size (the eager path baked it into construction).
    const fontSizeRef = useRef(fontSize);
    // Read inside attachSlot so the callback identity doesn't churn on toggle;
    // the effect below pushes the change to already-attached slots.
    const sideBySideRef = useRef(sideBySide);
    const wordWrapRef = useRef(wordWrap);
    const filesRef = useRef<ChangedFile[]>(files);
    const commentsForRef = useRef(commentsFor);
    commentsForRef.current = commentsFor;
    const viewedRef = useRef(viewed);
    viewedRef.current = viewed;
    const fileByPathRef = useRef<Map<string, ChangedFile>>(new Map());
    const saveRef = useRef<(path: string) => void>(() => {});
    const resolveRef = useRef<(path: string, kind: ConflictResolution) => void>(
      () => {},
    );
    const reconcileRef = useRef<(changedFiles?: string[] | null) => void>(() => {});
    const scheduleFrameRef = useRef<() => void>(() => {});
    const pendingReconcileRef = useRef<Set<string>>(new Set());
    const readHeadRef = useRef(head);
    // Set while the stack sits in a display:none tab, where every size and the
    // scroll position read 0.
    const hiddenRef = useRef(false);
    activeRef.current = active;
    fontSizeRef.current = fontSize;
    sideBySideRef.current = sideBySide;
    wordWrapRef.current = wordWrap;
    filesRef.current = files;
    fileByPathRef.current = useMemo(() => new Map(files.map((f) => [f.path, f])), [files]);
    const requestFor = useCallback((path: string): FileDiffRequest => {
      const file = fileByPathRef.current.get(path);
      return { path, status: file?.status, oldPath: file?.oldPath };
    }, []);
    // The mounted rows, as an inclusive index range.
    const [view, setView] = useState({ first: 0, last: -1 });
    const viewRef = useRef(view);
    if (layoutFilesRef.current !== files) {
      const prev = layoutFilesRef.current;
      rowsAnchorRef.current = prev
        ? captureRowsAnchor(layoutRef.current, prev.map((f) => f.path), scrollTopRef.current)
        : heldRowsAnchor(holdKey);
      layoutFilesRef.current = files;
      layoutRef.current.setRows(files.map((f) => f.path));
      layoutDirtyRef.current = true;
      // Mount what the viewport shows once it is back on its row: the old
      // range's indices name other files now, and a row left out of even one
      // render gives up its editor, blanking it until the diff is shown again.
      const anchor = rowsAnchorRef.current;
      if (anchor) {
        const top = anchoredTop(layoutRef.current, anchor) ?? scrollTopRef.current;
        viewRef.current = mountRange(layoutRef.current, top, viewportRef.current.height);
      }
    }

    const [ready, setReady] = useState(false);
    // Per-file row state lives in a store the rows subscribe to, so a settle
    // re-renders one row rather than the whole stack.
    const [rowStore] = useState(createDiffRowsStore);
    const patchRow = useCallback(
      (path: string, patch: Partial<DiffRowState>) => rowStore.getState().patch(path, patch),
      [rowStore],
    );
    const [failures] = useState(() => createDiffFailures(patchRow));
    const { take, keep, restore, holdAnchor } = useHeldStack(
      holdKey,
      entriesRef,
      rowStore,
      patchRow,
    );
    const setDirty = useCallback(
      (path: string, dirty: boolean) => patchRow(path, { dirty }),
      [patchRow],
    );

    const isEditable = useCallback(
      (path: string, binary: boolean) =>
        isPathEditable(mode, fileByPathRef.current.get(path)?.status, binary),
      [mode],
    );

    // Build a file's persistent entry (models + bookkeeping) from a fetched diff,
    // once. Returns the cached entry if it was already built (shared batch/single
    // fetches can both land here) so edits are never thrown away.
    const buildEntry = useCallback(
      (path: string, diff: FileDiffResult): Entry | null => {
        const existing = entriesRef.current.get(path);
        if (existing?.fetched) return existing;
        const monaco = monacoRef.current;
        if (!monaco || !poolLiveRef.current) return null;
        const binary = !!diff.binary || (isChangedImage(path) && !isSourceImage(path));
        const tooLarge = !!diff.tooLarge;
        const noEditor = binary || tooLarge;
        const original = noEditor ? "" : diff.original ?? "";
        const modified = noEditor ? "" : diff.modified ?? "";
        const models = noEditor
          ? null
          : makeDiffModels(monaco, mode, path, original, modified);
        const entry: Entry = {
          models,
          fetched: true,
          binary,
          tooLarge,
          editable: isEditable(path, noEditor),
          diskBaseline: modified,
          original,
          cleanVersionId: models ? models.modified.getAlternativeVersionId() : 0,
          viewState: null,
          stale: false,
        };
        entriesRef.current.set(path, entry);
        patchRow(path, {
          binary,
          tooLarge,
          sameText: !noEditor && original === modified,
          onlyWhitespace: !noEditor && onlyWhitespaceChanged(original, modified),
        });
        failures.loaded(path);
        restore(path, entry);
        return entry;
      },
      [mode, isEditable, patchRow, restore, failures],
    );

    // Fetch every not-yet-fetched path in ONE batch call, registering a shared
    // per-path promise so a concurrent ensureEntry resolves from the same fetch.
    const fetchBatch = useCallback(
      (paths: string[]) => {
        const missing = paths.filter(
          (p) => !entriesRef.current.get(p)?.fetched && !inflightRef.current.has(p),
        );
        if (missing.length === 0) return;
        const batch = REVIEW_SOURCES[mode]
          .fetchDiffs(
            projectRoot,
            missing.map(requestFor),
            baseBranch,
            head,
          )
          .then(
            (diffs) => ({ diffs, error: undefined }),
            (error: unknown) => ({ diffs: null, error }),
          );
        for (const path of missing) {
          const p = batch.then(({ diffs, error }) => {
            const diff = diffs?.[path];
            if (diff) return buildEntry(path, diff);
            failures.fail(path, error);
            return null;
          });
          inflightRef.current.set(path, p);
          void p.finally(() => {
            if (inflightRef.current.get(path) === p) inflightRef.current.delete(path);
          });
        }
      },
      [projectRoot, mode, baseBranch, head, requestFor, buildEntry, failures],
    );

    // Lazily fetch a single file's diff and build its entry, sharing any in-flight
    // batch/single fetch for the same path. The fallback for paths requested
    // outside a batch (e.g. scrollToFile racing the assignment pass).
    const ensureEntry = useCallback(
      async (path: string): Promise<Entry | null> => {
        const existing = entriesRef.current.get(path);
        if (existing?.fetched) return existing;
        const shared = inflightRef.current.get(path);
        if (shared) return shared;
        const p = (async (): Promise<Entry | null> => {
          let diff: FileDiffResult | undefined;
          let error: unknown;
          try {
            diff = await REVIEW_SOURCES[mode].fetchDiff(
              projectRoot,
              requestFor(path),
              baseBranch,
              head,
            );
          } catch (err) {
            error = err;
          }
          if (diff) return buildEntry(path, diff);
          failures.fail(path, error);
          return null;
        })();
        inflightRef.current.set(path, p);
        try {
          return await p;
        } finally {
          if (inflightRef.current.get(path) === p) inflightRef.current.delete(path);
        }
      },
      [projectRoot, mode, baseBranch, head, requestFor, buildEntry, failures],
    );

    // Where a slot's file body starts in the stack's content.
    const bodyTopOf = (slot: Slot) => {
      const layout = layoutRef.current;
      const i = slot.path ? layout.indexOf(slot.path) : -1;
      return (i >= 0 ? layout.top(i) : 0) + slot.bodyOffset;
    };

    // Put a revealed editor's window over the part of its file near the viewport
    // and scroll the editor to match, so the lines it draws sit where the full
    // diff would have them. `force` refits even when the window could stay.
    const placeSlot = useCallback((slot: Slot, force: boolean) => {
      if (slot.disposed || !slot.path || !slot.revealed) return;
      const bodyTop = bodyTopOf(slot);
      const prev = slot.win;
      const next = editorWindow(
        slot.full,
        scrollTopRef.current - bodyTop,
        viewportRef.current.height,
        force ? null : prev,
      );
      pinFindWidget(slot.editor, scrollTopRef.current + slot.headerHeight - bodyTop - next.top, next.height);
      if (next === prev) return;
      slot.win = next;
      slot.placing = true;
      try {
        slot.host.style.top = `${next.top}px`;
        slot.host.style.height = `${next.height}px`;
        if (force || prev?.height !== next.height) {
          slot.editor.layout({ width: viewportRef.current.width, height: next.height });
        }
        const orig = slot.editor.getOriginalEditor();
        const mod = slot.editor.getModifiedEditor();
        mod.setScrollTop(next.top, 1 /* Immediate */);
        orig.setScrollTop(next.top, 1 /* Immediate */);
        // Drawn now rather than on Monaco's next frame, so the moved window
        // never shows the lines it held before.
        mod.render();
        orig.render();
      } finally {
        slot.placing = false;
      }
    }, []);

    // Where the top of the screen, below the file's sticky header, falls in a
    // revealed slot's content.
    const viewTopInContent = useCallback(
      (slot: Slot) => scrollTopRef.current + slot.headerHeight - bodyTopOf(slot),
      [],
    );

    const releaseAnchor = useCallback((slot: Slot) => {
      slot.anchor?.dispose();
      slot.anchor = null;
    }, []);

    // A change from disk to a file whose top is above the screen would push
    // the lines being read down the screen: hold the line at the top in place.
    const holdLineOnScreen = useCallback((path: string) => {
      const slot = slotsRef.current.find((s) => s.path === path && s.revealed && s.win);
      if (!slot) return;
      const y = viewTopInContent(slot);
      if (y <= 0 || y >= slot.full) return;
      releaseAnchor(slot);
      slot.anchor = anchorLine(slot.editor.getModifiedEditor(), y);
      slot.anchorUntil = performance.now() + ANCHOR_HOLD_MS;
    }, [viewTopInContent, releaseAnchor]);

    const keepHeldLine = useCallback((slot: Slot) => {
      const anchor = slot.anchor;
      const c = scrollRef.current;
      if (!anchor || !c) return;
      if (performance.now() > slot.anchorUntil) {
        releaseAnchor(slot);
        return;
      }
      const delta = anchor.shift(viewTopInContent(slot));
      if (Math.abs(delta) < 1) return;
      moveScroll(c, c.scrollTop + delta);
      placeSlot(slot, false);
      scheduleFrameRef.current();
    }, [viewTopInContent, releaseAnchor, placeSlot]);

    // Size a slot's diff to its content and cache the height for the placeholder
    // shown when the editor later recycles away from this file. Never touches
    // scroll: the frame observer keeps the viewport in place as the row resizes.
    const applyLayout = useCallback((slot: Slot) => {
      if (slot.disposed || !slot.path) return;
      // A hidden (settling) editor measures at its small size: laid out at its
      // content height it would draw every line of the file.
      if (!slot.revealed) {
        slot.editor.layout({ width: viewportRef.current.width, height: DEFAULT_SLOT_HEIGHT });
        return;
      }
      const body = frameBodyRef.current.get(slot.path);
      if (!body) return;
      slot.full = contentHeight(slot.editor);
      body.style.minHeight = `${slot.full}px`;
      patchRow(slot.path, { height: slot.full });
      placeSlot(slot, true);
      keepHeldLine(slot);
    }, [patchRow, placeSlot, keepHeldLine]);

    // The rows to mount for the current scroll position; true when it changed.
    const updateView = useCallback((): boolean => {
      const next = mountRange(layoutRef.current, scrollTopRef.current, viewportRef.current.height);
      const prev = viewRef.current;
      if (!layoutDirtyRef.current && prev.first === next.first && prev.last === next.last) {
        return false;
      }
      layoutDirtyRef.current = false;
      viewRef.current = next;
      setView(next);
      return true;
    }, []);

    // The file occupying the top of the viewport.
    const activePath = useCallback((): string | null => {
      const i = layoutRef.current.indexAt(scrollTopRef.current + 4);
      return i >= 0 ? filesRef.current[i]?.path ?? null : null;
    }, []);

    // A settled editor lays out at its content height. Pure: the frame's
    // ResizeObserver sees the new height and keeps the viewport in place.
    const flushLayouts = useCallback(() => {
      layoutRafRef.current = null;
      const batch = [...pendingLayoutRef.current];
      pendingLayoutRef.current.clear();
      for (const slot of batch) applyLayout(slot);
    }, [applyLayout]);    const scheduleLayout = useCallback(
      (slot: Slot) => {
        pendingLayoutRef.current.add(slot);
        if (layoutRafRef.current != null) return;
        layoutRafRef.current = requestAnimationFrame(flushLayouts);
      },
      [flushLayouts],
    );

    // Move a slot's host back to the hidden holding area and detach its model,
    // preserving the file's view state and unsaved edits (held in the model).
    const parkSlot = useCallback((slot: Slot) => {
      if (slot.disposed) return;
      if (slot.path) {
        const entry = entriesRef.current.get(slot.path);
        if (entry) entry.viewState = slot.editor.saveViewState();
      }
      slot.subs.forEach((s) => s.dispose());
      slot.subs = [];
      slot.editor.setModel(null);
      slot.viewModel?.dispose();
      slot.viewModel = null;
      slot.host.style.visibility = "";
      slot.host.style.position = "";
      slot.host.style.top = "";
      slot.revealed = false;
      slot.win = null;
      releaseAnchor(slot);
      holdingRef.current?.appendChild(slot.host);
      slot.path = null;
      slot.token++;
    }, [releaseAnchor]);

    // Stale files attached in one pass are checked against disk in one fetch.
    const queueReconcile = useCallback((path: string) => {
      const pending = pendingReconcileRef.current;
      if (pending.size === 0) {
        window.setTimeout(() => {
          const paths = [...pending];
          pending.clear();
          reconcileRef.current(paths);
        }, 0);
      }
      pending.add(path);
    }, []);

    // Bind a pool editor to a file: swap in its models, move the host into the
    // file's body, wire dirty/height/save, and restore its view state.
    const attachSlot = useCallback(
      async (slot: Slot, path: string) => {
        if (slot.path === path) return;
        const token = ++slot.token;
        if (slot.path) parkSlot(slot);
        slot.token = token;
        slot.path = path;
        const entry = await ensureEntry(path);
        if (slot.disposed || slot.token !== token) return; // disposed or reassigned mid-fetch
        if (!entry || entry.binary || !entry.models) {
          slot.path = null;
          return;
        }
        const body = frameBodyRef.current.get(path);
        if (!body) {
          slot.path = null;
          return;
        }
        const editor = slot.editor;
        slot.revealed = false;
        // Attach hidden and out of flow so the body keeps showing its placeholder
        // while monaco computes the diff and collapses unchanged regions; the
        // editor measures off-screen and is revealed once, at its final height.
        slot.host.style.width = "100%";
        slot.host.style.position = "absolute";
        slot.host.style.top = "0";
        slot.host.style.visibility = "hidden";
        slot.host.style.height = `${DEFAULT_SLOT_HEIGHT}px`;
        body.appendChild(slot.host);
        slot.viewModel = editor.createViewModel({
          original: entry.models.original,
          modified: entry.models.modified,
        });
        editor.setModel(slot.viewModel);
        editor.updateOptions({ readOnly: !entry.editable });
        showWholeFileChange(editor, slot.host, wholeFileChange(entry.models), sideBySideRef.current);
        if (entry.viewState) editor.restoreViewState(entry.viewState);
        editor.layout({ width: viewportRef.current.width, height: DEFAULT_SLOT_HEIGHT });

        const orig = editor.getOriginalEditor();
        const mod = editor.getModifiedEditor();

        let quietTimer = 0;
        let maxTimer = 0;
        let fallbackTimer = 0;
        const clearRevealTimers = () => {
          if (quietTimer) clearTimeout(quietTimer);
          if (maxTimer) clearTimeout(maxTimer);
          if (fallbackTimer) clearTimeout(fallbackTimer);
          quietTimer = 0;
          maxTimer = 0;
          fallbackTimer = 0;
        };
        const reveal = () => {
          clearRevealTimers();
          if (slot.disposed || slot.token !== token || slot.revealed || slot.path !== path) return;
          slot.revealed = true;
          slot.full = contentHeight(editor);
          // The body holds the diff's full height; the editor stays out of flow
          // as a window over it. Set synchronously too, so a short file doesn't
          // keep the taller placeholder floor for the frame until React drops it.
          body.style.minHeight = `${slot.full}px`;
          const frame = frameRef.current.get(path);
          const frameTop = frame?.getBoundingClientRect().top;
          slot.bodyOffset = frameTop === undefined ? 0 : body.getBoundingClientRect().top - frameTop;
          slot.headerHeight = frame?.firstElementChild?.getBoundingClientRect().height ?? 0;
          slot.host.style.visibility = "";
          placeSlot(slot, true);
          patchRow(path, { height: slot.full });
        };
        // Until the worker hands back the diff, the editor holds both files at
        // full height: revealing then would paint every line and pin that height
        // on the placeholder for good. So the timers only start once the diff is
        // in, and the quiet timer re-arms on every settle after that, so we
        // reveal at the FINAL collapsed height, not the first (still-tall) pass.
        const bumpReveal = () => {
          if (slot.revealed || editor.getLineChanges() === null) return;
          if (!maxTimer) maxTimer = window.setTimeout(reveal, REVEAL_MAX_MS);
          if (quietTimer) clearTimeout(quietTimer);
          quietTimer = window.setTimeout(reveal, REVEAL_QUIET_MS);
        };
        fallbackTimer = window.setTimeout(reveal, REVEAL_FALLBACK_MS);
        bumpReveal();

        const onSize = () => {
          if (slot.revealed) scheduleLayout(slot);
          else bumpReveal();
        };
        slot.subs.push(orig.onDidContentSizeChange(onSize));
        slot.subs.push(mod.onDidContentSizeChange(onSize));
        slot.subs.push(
          editor.onDidUpdateDiff(() => {
            if (slot.revealed) scheduleLayout(slot);
            else bumpReveal();
          }),
        );
        slot.subs.push({ dispose: clearRevealTimers });
        // The editor scrolled itself (the caret moved past the window, a find):
        // the window follows it, and the stack scrolls by as much, so the lines
        // stay where they were on screen. A scroll from a size change is left
        // to the relayout that follows it.
        slot.subs.push(
          mod.onDidScrollChange((e) => {
            const win = slot.win;
            if (!e.scrollTopChanged || e.scrollHeightChanged || slot.placing || !win) return;
            if (!slot.revealed || contentHeight(editor) !== slot.full) return;
            const delta = e.scrollTop - win.top;
            const c = scrollRef.current;
            if (Math.abs(delta) < 1 || !c) return;
            slot.win = { top: e.scrollTop, height: win.height };
            slot.host.style.top = `${e.scrollTop}px`;
            moveScroll(c, c.scrollTop + delta);
            scheduleFrameRef.current();
          }),
        );
        slot.subs.push(onFindWidgetShown(editor, () => placeSlot(slot, false)));
        const monaco = monacoRef.current;
        if (monaco) {
          slot.subs.push(followCaret(monaco, editor, () => scrollRef.current, () => scheduleFrameRef.current()));
        }
        slot.subs.push(
          mod.onDidChangeModelContent(() => {
            if (suppressRef.current) return;
            const e = entriesRef.current.get(path);
            if (!e?.models) return;
            setDirty(path, e.models.modified.getAlternativeVersionId() !== e.cleanVersionId);
          }),
        );
        if (monaco && commentsForRef.current) {
          slot.subs.push(attachLineComments(monaco, editor, commentsForRef.current, path));
        }
        if (entry.stale) {
          entry.stale = false;
          queueReconcile(path);
        }
      },
      [parkSlot, ensureEntry, scheduleLayout, patchRow, setDirty, queueReconcile, placeSlot],
    );

    // Build one pool editor on demand and register it, up to POOL_SIZE. Editors
    // are created lazily (when assignment needs a slot and none is free) instead
    // of all POOL_SIZE up front, so first paint only pays for the editors the
    // viewport actually needs. Born with the current theme and font size; the
    // shared observeMonacoTheme (global setTheme) re-themes it on later flips.
    const createSlot = useCallback((): Slot | null => {
      const monaco = monacoRef.current;
      const holding = holdingRef.current;
      if (!poolLiveRef.current || !monaco || !holding) return null;
      if (slotsRef.current.length >= POOL_SIZE) return null;
      const host = document.createElement("div");
      host.className = "lpm-stack-slot";
      host.style.width = "100%";
      holding.appendChild(host);
      const editor = monaco.editor.createDiffEditor(host, {
        ...READ_HEAVY_DIFF_OPTIONS,
        theme: currentMonacoTheme(),
        automaticLayout: false,
        readOnly: true,
        originalEditable: false,
        renderSideBySide: true,
        renderSideBySideInlineBreakpoint: SPLIT_MIN_WIDTH,
        ...wrapOptions(wordWrapRef.current),
        ignoreTrimWhitespace: useDiffWhitespace.getState().hidden,
        hideUnchangedRegions: { enabled: true },
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        // The find box is pinned over the lines on screen (pinFindWidget), so
        // no blank band is needed above the file's first line.
        find: { addExtraSpaceOnTop: false },
        // The stack scrolls, never the editor: a wheel over a windowed editor
        // would otherwise scroll its window instead of the page.
        scrollbar: {
          vertical: "hidden",
          handleMouseWheel: false,
          alwaysConsumeMouseWheel: false,
          horizontalScrollbarSize: 10,
        },
        renderOverviewRuler: false,
        overviewRulerLanes: 0,
        fontSize: fontSizeRef.current,
        fontFamily: MONACO_FONT_FAMILY,
        lineNumbers: "on",
        fixedOverflowWidgets: true,
      });
      const slot: Slot = {
        host,
        editor,
        viewModel: null,
        path: null,
        token: 0,
        subs: [],
        revealed: false,
        disposed: false,
        full: 0,
        win: null,
        bodyOffset: 0,
        headerHeight: 0,
        placing: false,
        anchor: null,
        anchorUntil: 0,
      };
      panSidewaysOnWheel(host, editor);
      editor
        .getModifiedEditor()
        .addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
          if (slot.path) saveRef.current(slot.path);
        });
      slotsRef.current.push(slot);
      return slot;
    }, []);

    // Let go of the models of clean files far from the view; they are fetched
    // again if the view comes back to them, their row keeping its height.
    const evictFarEntries = useCallback(() => {
      const entries = entriesRef.current;
      const attached = new Set(slotsRef.current.map((s) => s.path));
      const rows = rowStore.getState().rows;
      const idle: string[] = [];
      for (const [path, entry] of entries) {
        if (!entry.models || attached.has(path) || savingRef.current.has(path)) continue;
        const row = rows[path];
        if (row?.dirty || row?.theirs !== undefined) continue;
        idle.push(path);
      }
      const layout = layoutRef.current;
      const center = layout.indexAt(scrollTopRef.current);
      for (const path of entriesToEvict(idle, (p) => layout.indexOf(p), center)) {
        const models = entries.get(path)?.models;
        entries.delete(path);
        models?.original.dispose();
        models?.modified.dispose();
      }
    }, [rowStore]);

    // Assign pool editors to the visible files (document order, capped at the pool
    // size), recycling editors off files that scrolled away and creating new ones
    // (up to the cap) when no free editor is available.
    const flinging = useCallback(() => {
      if (performance.now() - lastScrollEventRef.current > FLING_SETTLE_MS) return false;
      return scrollSampleRef.current.v * FLING_WINDOW_MS > viewportRef.current.height;
    }, []);

    const deferSync = useCallback(() => {
      if (deferredSyncRef.current != null) return;
      deferredSyncRef.current = window.setTimeout(() => {
        deferredSyncRef.current = null;
        syncRef.current();
      }, FLING_RECHECK_MS);
    }, []);

    const syncAssignments = useCallback(() => {
      if (!poolLiveRef.current) return;
      if (flinging()) {
        deferSync();
        return;
      }
      const slots = slotsRef.current;
      // Rows in the viewport first, then the margins: the worker diffs in
      // request order, so what is on screen never waits behind what is not.
      const layout = layoutRef.current;
      const top = scrollTopRef.current;
      const height = viewportRef.current.height;
      const inView = layout.range(top, top + height);
      const inReach = layout.range(top - ASSIGN_MARGIN_PX, top + height + ASSIGN_MARGIN_PX);
      const targets: string[] = [];
      const consider = (i: number) => {
        const path = filesRef.current[i].path;
        const e = entriesRef.current.get(path);
        if (viewedRef.current?.has(path) || failures.isWaiting(path)) return;
        if (!e?.binary && !e?.tooLarge && !targets.includes(path)) targets.push(path);
      };
      for (let i = inView?.[0] ?? 0; inView && i <= inView[1] && targets.length < POOL_SIZE; i++) {
        consider(i);
      }
      for (let i = inReach?.[0] ?? 0; inReach && i <= inReach[1] && targets.length < POOL_SIZE; i++) {
        consider(i);
      }
      // Fetch every visible target still missing an entry in one batch call; each
      // attachSlot below then resolves from the shared per-path promise.
      fetchBatch(targets);
      const targetSet = new Set(targets);
      const held = new Set(
        slots.map((s) => s.path).filter((p): p is string => !!p && targetSet.has(p)),
      );
      const free = slots.filter((s) => !s.path || !targetSet.has(s.path));
      let fi = 0;
      for (const path of targets) {
        if (held.has(path)) continue;
        let slot = fi < free.length ? free[fi++] : null;
        if (!slot) {
          slot = createSlot();
          if (!slot) break;
        }
        attachSlot(slot, path);
      }
      for (const slot of free.slice(fi)) {
        if (slot.path) parkSlot(slot);
      }
      evictFarEntries();
    }, [attachSlot, parkSlot, fetchBatch, createSlot, flinging, deferSync, evictFarEntries, failures]);
    syncRef.current = syncAssignments;

    // One that loads on a retry shows the reads work again, so the rest of the
    // failed files are read again with it.
    const onRetryRow = useCallback(
      (path: string) => {
        failures.retry(path);
        fetchBatch([path]);
        void inflightRef.current.get(path)?.then((entry) => {
          if (!entry) return;
          failures.release();
          syncRef.current();
        });
      },
      [failures, fetchBatch],
    );

    // --- save / conflict / reconcile (per file, mirrors the single-file pane) ---

    const casWrite = useCallback(
      async (path: string, expected: string, quiet = false): Promise<SaveResult> => {
        const entry = entriesRef.current.get(path);
        if (!entry?.models) return "failed";
        const content = entry.models.modified.getValue();
        savingRef.current.add(path);
        let res: { written?: boolean; currentContent?: string };
        try {
          res = await WriteFileIfUnchanged(joinAbs(projectRoot, path), expected, content);
        } catch (e) {
          savingRef.current.delete(path);
          toast.error(e instanceof Error ? e.message : "Could not save file");
          return "failed";
        }
        if (res?.written) {
          entry.diskBaseline = content;
          entry.cleanVersionId = entry.models.modified.getAlternativeVersionId();
          patchRow(path, { dirty: false, theirs: undefined });
          if (!quiet) toast.success("Saved");
        } else {
          patchRow(path, { theirs: res?.currentContent ?? "" });
        }
        savingRef.current.delete(path);
        return res?.written ? "saved" : "conflict";
      },
      [projectRoot, patchRow],
    );

    const saveFile = useCallback(
      (path: string) => {
        const entry = entriesRef.current.get(path);
        if (
          !entry?.models ||
          entry.binary ||
          !rowStore.getState().rows[path]?.dirty ||
          !isEditable(path, entry.binary) ||
          savingRef.current.has(path)
        ) {
          return;
        }
        void casWrite(path, entry.diskBaseline);
      },
      [casWrite, rowStore, isEditable],
    );
    saveRef.current = saveFile;

    const resolveConflict = useCallback(
      (path: string, kind: ConflictResolution) => {
        const theirs = rowStore.getState().rows[path]?.theirs;
        const entry = entriesRef.current.get(path);
        const dismiss = () => patchRow(path, { theirs: undefined });
        if (theirs === undefined || !entry?.models || kind === "dismiss") {
          dismiss();
          return;
        }
        if (kind === "theirs") {
          suppressRef.current = true;
          syncModelText(entry.models.modified, theirs);
          suppressRef.current = false;
          entry.diskBaseline = theirs;
          entry.cleanVersionId = entry.models.modified.getAlternativeVersionId();
          patchRow(path, { dirty: false, theirs: undefined });
          return;
        }
        void casWrite(path, theirs);
      },
      [rowStore, patchRow, casWrite],
    );
    resolveRef.current = resolveConflict;

    // Stable identities handed to every row so a state change in one file (which
    // re-creates saveFile/resolveConflict via their deps) doesn't invalidate the
    // memo of untouched rows. Each wrapper reads the latest handler through a ref.
    const onSaveRow = useCallback((path: string) => saveRef.current(path), []);
    const onResolveRow = useCallback(
      (path: string, kind: ConflictResolution) => resolveRef.current(path, kind),
      [],
    );

    const toggleViewedRef = useRef(onToggleViewed);
    toggleViewedRef.current = onToggleViewed;
    // A file folded away from its middle would leave the screen on whatever
    // comes after it: go to its top first, so the next file follows.
    const onToggleViewedRow = useCallback((path: string) => {
      const c = scrollRef.current;
      const top = layoutRef.current.top(layoutRef.current.indexOf(path));
      if (c && !viewedRef.current?.has(path) && top < scrollTopRef.current) moveScroll(c, top);
      toggleViewedRef.current?.(path);
    }, []);

    // Follow disk for clean buffers and raise a conflict for dirty ones. Only the
    // files backed by an editor (the visible window) are fetched now; the rest
    // are settled when an editor next attaches to them.
    const reconcile = useCallback(async (changedFiles?: string[] | null) => {
      if (!activeRef.current) return;
      readHeadRef.current = head;
      const changedSet = Array.isArray(changedFiles)
        ? new Set(changedFiles.map((p) => p.toLowerCase()))
        : null;
      const touched = (p: string) => !changedSet || changedSet.has(p.toLowerCase());
      if (failures.release(touched)) syncRef.current();
      const attached = new Set(
        slotsRef.current.map((s) => s.path).filter((p): p is string => !!p),
      );
      // Off screen, a file is flagged so its next attach checks it against disk
      // after showing what it has, which leaves an unchanged file without a
      // flash; one without an editor (binary, too large) is simply refetched.
      for (const [path, entry] of [...entriesRef.current]) {
        if (attached.has(path) || savingRef.current.has(path) || !touched(path)) continue;
        if (entry.models) {
          entry.stale = true;
          continue;
        }
        entriesRef.current.delete(path);
      }
      const paths = [...attached]
        .filter((p) => !savingRef.current.has(p))
        .filter(touched)
        .filter((p) => {
          const e = entriesRef.current.get(p);
          return !!e?.models && !e.binary;
        });
      if (paths.length === 0) return;
      // An entry rebuilt while the fetch was out holds newer text than it.
      const fetchedFor = new Map(paths.map((p) => [p, entriesRef.current.get(p)]));
      let map: Record<string, FileDiffResult>;
      try {
        map = await REVIEW_SOURCES[mode].fetchDiffs(
          projectRoot,
          paths.map(requestFor),
          baseBranch,
          head,
        );
      } catch {
        return;
      }
      for (const path of paths) {
        const diff = map[path];
        if (!diff) continue;
        if (savingRef.current.has(path)) continue;
        const entry = entriesRef.current.get(path);
        if (!entry?.models || entry.binary || entry !== fetchedFor.get(path)) continue;
        if (diff.binary || diff.tooLarge) continue;
        const disk = diff.modified ?? "";
        const original = diff.original ?? "";
        const editable = isEditable(path, false);
        if (editable !== entry.editable) {
          entry.editable = editable;
          slotsRef.current.find((s) => s.path === path)?.editor.updateOptions({
            readOnly: !editable,
          });
        }
        if (original !== entry.original || disk !== entry.diskBaseline) holdLineOnScreen(path);
        patchRow(path, { sameText: original === disk, onlyWhitespace: onlyWhitespaceChanged(original, disk) });
        if (original !== entry.original) {
          entry.original = original;
          suppressRef.current = true;
          syncModelText(entry.models.original, original);
          suppressRef.current = false;
        }
        if (disk === entry.diskBaseline) continue;
        const dirty =
          entry.models.modified.getAlternativeVersionId() !== entry.cleanVersionId;
        if (dirty) {
          patchRow(path, { theirs: disk });
          continue;
        }
        suppressRef.current = true;
        syncModelText(entry.models.modified, disk);
        suppressRef.current = false;
        entry.diskBaseline = disk;
        entry.cleanVersionId = entry.models.modified.getAlternativeVersionId();
      }
    }, [projectRoot, mode, baseBranch, head, requestFor, isEditable, patchRow, holdLineOnScreen, failures]);
    reconcileRef.current = reconcile;

    // With a `head`, both sides are saved copies, which nothing here changes:
    // only a `head` that moved on, as a turn still going does, is read again.
    useGitChanged(projectRoot, head ? NOTHING : reconcile);
    useEffect(() => {
      if (active && (!head || head !== readHeadRef.current)) reconcile();
    }, [active, head, reconcile]);

    // --- editor pool lifecycle ---

    useEffect(() => {
      if (!holdingRef.current) return;
      let cancelled = false;
      const monaco = setupMonaco();
      defineMonacoThemes(monaco);
      monacoRef.current = monaco;
      const disposeTheme = observeMonacoTheme(monaco);
      slotsRef.current = [];
      poolLiveRef.current = true;
      take((path) => fileByPathRef.current.has(path));
      if (!cancelled) setReady(true);
      return () => {
        cancelled = true;
        poolLiveRef.current = false;
        disposeTheme();
        // Dispose every editor that exists at teardown — the eager ones never
        // exist now, so this is exactly the set createSlot built lazily.
        slotsRef.current.forEach((s) => {
          s.disposed = true;
          s.subs.forEach((d) => d.dispose());
          s.subs = [];
          disposeDiffEditor(s.editor, s.viewModel);
          s.viewModel = null;
          s.host.remove();
        });
        slotsRef.current = [];
        keep();
        entriesRef.current.forEach((e) => {
          try {
            e.models?.original.dispose();
            e.models?.modified.dispose();
          } catch {
            // already disposed
          }
        });
        entriesRef.current.clear();
      };
      // Monaco is set up once; editors are created lazily by syncAssignments and
      // font-size changes are pushed via updateOptions below.
    }, [take, keep]);

    useEffect(() => {
      slotsRef.current.forEach((s) => s.editor.updateOptions({ fontSize }));
    }, [fontSize]);

    // Push a Split/Unified toggle to every already-attached editor. Added and
    // deleted files stay pinned to their single column; only modified files
    // follow the toggle. Content height changes with the layout, so route the
    // re-measure through the shared layout path.
    useEffect(() => {
      for (const slot of slotsRef.current) {
        if (!slot.path) continue;
        const entry = entriesRef.current.get(slot.path);
        if (!entry?.models) continue;
        slot.editor.updateOptions({ renderSideBySide: !wholeFileChange(entry.models) && sideBySide });
        scheduleLayout(slot);
      }
    }, [sideBySide, scheduleLayout]);

    // Wrapping changes every line's height, so each attached editor re-measures.
    useEffect(() => {
      for (const slot of slotsRef.current) {
        slot.editor.updateOptions(wrapOptions(wordWrap));
        if (slot.path) scheduleLayout(slot);
      }
    }, [wordWrap, scheduleLayout]);

    // So does leaving out the lines that only moved sideways.
    useEffect(
      () =>
        useDiffWhitespace.subscribe(({ hidden }) => {
          for (const slot of slotsRef.current) {
            slot.editor.updateOptions({ ignoreTrimWhitespace: hidden });
            if (slot.path) scheduleLayout(slot);
          }
        }),
      [scheduleLayout],
    );

    useEffect(() => {
      if (!onDirtyPathsChange) return;
      onDirtyPathsChange(rowStore.getState().dirtyPaths);
      const unsubscribe = rowStore.subscribe((s, prev) => {
        if (s.dirtyPaths !== prev.dirtyPaths) onDirtyPathsChange(s.dirtyPaths);
      });
      // Unmounted, the stack takes its edits with it.
      return () => {
        unsubscribe();
        onDirtyPathsChange(new Set());
      };
    }, [rowStore, onDirtyPathsChange]);

    // Runs once per animation frame at most: reads the scroll position (the one
    // DOM read per frame), assigns editors, mounts the rows now in reach, and
    // reports the file under the viewport top.
    const runFrame = useCallback(() => {
      frameRafRef.current = null;
      const c = scrollRef.current;
      if (!c || c.clientHeight === 0) return;
      const y = c.scrollTop;
      atEndRef.current = y > 0 && y >= c.scrollHeight - c.clientHeight - 2;
      if (sampleVelocityRef.current) {
        sampleVelocityRef.current = false;
        const sample = scrollSampleRef.current;
        const t = performance.now();
        if (sample.t) sample.v = Math.abs(y - sample.y) / Math.max(1, t - sample.t);
        scrollSampleRef.current = { t, y, v: sample.v };
      }
      scrollTopRef.current = y;
      for (const slot of slotsRef.current) placeSlot(slot, false);
      const at = layoutRef.current.indexAt(y);
      const atPath = at >= 0 ? filesRef.current[at]?.path : undefined;
      if (atPath) holdAnchor(atPath, y - layoutRef.current.top(at));
      // A changed view assigns from its effect, once the rows are in the DOM.
      if (!updateView()) syncRef.current();
      if (!onActiveFileChange || suppressAnchorRef.current) return;
      const p = activePath();
      if (p && p !== lastActiveRef.current) {
        lastActiveRef.current = p;
        onActiveFileChange(p);
      }
    }, [updateView, activePath, onActiveFileChange, holdAnchor, placeSlot]);
    const runFrameRef = useRef(runFrame);
    runFrameRef.current = runFrame;

    const scheduleFrame = useCallback(() => {
      if (frameRafRef.current != null) return;
      frameRafRef.current = requestAnimationFrame(() => runFrameRef.current());
    }, []);
    scheduleFrameRef.current = scheduleFrame;

    useEffect(() => {
      if (ready) syncAssignments();
    }, [view, ready, syncAssignments]);

    // Measured row heights feed the layout. A row above the viewport's top row
    // changing height would shove the viewport (WKWebView has no CSS
    // overflow-anchor), so the scroll position moves with it, before paint.
    useEffect(() => {
      const observer = new ResizeObserver((entries) => {
        const layout = layoutRef.current;
        const c = scrollRef.current;
        // A display:none tab measures every row 0 tall; taken as real, showing
        // the tab again would grow them all back and shove the viewport.
        if (!c || c.clientHeight === 0) return;
        const anchor = layout.indexAt(scrollTopRef.current);
        let shift = 0;
        let changed = false;
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          const path = el.dataset.path;
          if (!path) continue;
          const i = layout.indexOf(path);
          if (i < 0) continue;
          const delta = layout.setHeight(path, entry.borderBoxSize?.[0]?.blockSize ?? el.offsetHeight);
          if (delta === 0) continue;
          changed = true;
          if (i < anchor) shift += delta;
        }
        if (!changed) return;
        layoutDirtyRef.current = true;
        if (atEndRef.current && !suppressAnchorRef.current) {
          moveScroll(c, c.scrollHeight - c.clientHeight);
        } else if (shift && !suppressAnchorRef.current) {
          moveScroll(c, c.scrollTop + shift);
        }
        scheduleFrame();
      });
      frameObserverRef.current = observer;
      frameRef.current.forEach((el) => observer.observe(el));
      return () => {
        observer.disconnect();
        frameObserverRef.current = null;
      };
    }, [scheduleFrame]);

    // The lead comes when it's read, and can grow: a file being read stays where it
    // is, as with a row above it. At the very top, the lead is what shows.
    const hasLead = !!lead;
    useLayoutEffect(() => {
      const el = leadRef.current;
      if (!el) return;
      const measure = () => {
        const c = scrollRef.current;
        if (!c || c.clientHeight === 0) return;
        const readingFile = scrollTopRef.current > 0 && scrollTopRef.current >= layoutRef.current.top(0);
        const delta = layoutRef.current.setLead(el.offsetHeight);
        if (delta === 0) return;
        layoutDirtyRef.current = true;
        if (readingFile && !suppressAnchorRef.current) moveScroll(c, c.scrollTop + delta);
        scheduleFrame();
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }, [hasLead, scheduleFrame]);

    // Drop bookkeeping for files that left the changeset; keep everything else so
    // unsaved edits survive an unrelated list change.
    useEffect(() => {
      const valid = new Set(files.map((f) => f.path));
      const departed = new Set<string>(failures.prune(valid));
      for (const path of [...entriesRef.current.keys()]) {
        if (valid.has(path)) continue;
        departed.add(path);
        const slot = slotsRef.current.find((s) => s.path === path);
        if (slot) parkSlot(slot);
        const entry = entriesRef.current.get(path);
        entry?.models?.original.dispose();
        entry?.models?.modified.dispose();
        entriesRef.current.delete(path);
      }
      for (const path of [...frameRefCbs.current.keys()]) {
        if (!valid.has(path)) frameRefCbs.current.delete(path);
      }
      for (const path of [...frameBodyRefCbs.current.keys()]) {
        if (!valid.has(path)) frameBodyRefCbs.current.delete(path);
      }
      // Prune the row state of departed files too, or a stale classification
      // (e.g. was-binary) lingers if the path returns, and onDirtyPathsChange
      // reports files no longer in the changeset.
      if (departed.size > 0) rowStore.getState().drop(departed);
      scheduleFrame();
    }, [files, parkSlot, rowStore, scheduleFrame, failures]);

    // Before paint, put the viewport back on the row it was reading, or on the
    // next one still listed when that row left with the change.
    useLayoutEffect(() => {
      const anchor = rowsAnchorRef.current;
      rowsAnchorRef.current = null;
      if (!anchor) return;
      const c = scrollRef.current;
      const target = anchoredTop(layoutRef.current, anchor);
      if (c && target !== null && Math.abs(target - scrollTopRef.current) >= 1) {
        scrollTopRef.current = target;
        scrollSampleRef.current.y = target;
        if (c.clientHeight > 0) moveScroll(c, target);
      }
      updateView();
    }, [files, updateView]);

    const onSplitFitsChangeRef = useRef(onSplitFitsChange);
    onSplitFitsChangeRef.current = onSplitFitsChange;

    // Relayout attached editors when the container width changes (split drag etc.).
    useEffect(() => {
      const root = scrollRef.current;
      if (!root || typeof ResizeObserver === "undefined") return;
      viewportRef.current = { width: root.clientWidth, height: root.clientHeight };
      onSplitFitsChangeRef.current?.(splitFits(root.clientWidth));
      scheduleFrame();
      const ro = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (!rect) return;
        // Hidden in a background tab: keep the last real size and leave the
        // editors be, so showing the tab again costs nothing.
        if (rect.height === 0) {
          hiddenRef.current = true;
          return;
        }
        const widthChanged = rect.width !== viewportRef.current.width;
        viewportRef.current = { width: rect.width, height: rect.height };
        if (hiddenRef.current) {
          hiddenRef.current = false;
          // Not every engine keeps a display:none box's scroll position.
          if (Math.abs(root.scrollTop - scrollTopRef.current) > 1) {
            moveScroll(root, scrollTopRef.current);
          }
        }
        if (widthChanged) {
          onSplitFitsChangeRef.current?.(splitFits(rect.width));
          slotsRef.current.forEach((s) => {
            if (s.path) scheduleLayout(s);
          });
        }
        scheduleFrame();
      });
      ro.observe(root);
      return () => ro.disconnect();
    }, [scheduleLayout, scheduleFrame]);

    // Drop any queued layout RAF / scroll-suppress timer on unmount so a
    // StrictMode double-mount can't flush against disposed slots.
    useEffect(
      () => () => {
        if (layoutRafRef.current != null) cancelAnimationFrame(layoutRafRef.current);
        layoutRafRef.current = null;
        pendingLayoutRef.current.clear();
        if (scrollSuppressTimerRef.current != null)
          clearTimeout(scrollSuppressTimerRef.current);
        scrollSuppressTimerRef.current = null;
        if (frameRafRef.current != null) cancelAnimationFrame(frameRafRef.current);
        frameRafRef.current = null;
        if (deferredSyncRef.current != null) clearTimeout(deferredSyncRef.current);
        deferredSyncRef.current = null;
      },
      [],
    );

    // A scroll runs the frame; the one our own compensation causes is not a
    // user scroll, so it counts for neither the velocity nor the settle time.
    useEffect(() => {
      const c = scrollRef.current;
      if (!c) return;
      const onScroll = () => {
        const own = ownScrollTopRef.current;
        ownScrollTopRef.current = null;
        if (own !== null && Math.abs(c.scrollTop - own) < 1) return;
        lastScrollEventRef.current = performance.now();
        sampleVelocityRef.current = true;
        for (const slot of slotsRef.current) if (slot.anchor) releaseAnchor(slot);
        scheduleFrame();
      };
      c.addEventListener("scroll", onScroll, { passive: true });
      return () => c.removeEventListener("scroll", onScroll);
    }, [scheduleFrame, releaseAnchor]);

    useImperativeHandle(
      ref,
      () => ({
        saveFile: async (path: string) => {
          const entry = await ensureEntry(path);
          if (!rowStore.getState().rows[path]?.dirty) return "saved";
          return entry?.models ? casWrite(path, entry.diskBaseline, true) : "failed";
        },
        scrollToFile: (path: string) => {
          const c = scrollRef.current;
          const i = layoutRef.current.indexOf(path);
          if (!c || i < 0) return;
          // Let the smooth scroll own scrollTop; resume anchoring once it lands,
          // and land exactly: rows measured on the way may have moved the target.
          suppressAnchorRef.current = true;
          if (scrollSuppressTimerRef.current != null)
            clearTimeout(scrollSuppressTimerRef.current);
          scrollSuppressTimerRef.current = window.setTimeout(() => {
            suppressAnchorRef.current = false;
            scrollSuppressTimerRef.current = null;
            const target = layoutRef.current.top(i);
            if (Math.abs(c.scrollTop - target) > 1) c.scrollTo({ top: target });
          }, 500);
          c.scrollTo({ top: layoutRef.current.top(i), behavior: "smooth" });
        },
      }),
      [ensureEntry, casWrite, rowStore],
    );

    // Memoize per path so React invokes the ref only on real mount/unmount; an
    // inline ref is a new function each render, re-observing every frame on
    // unrelated state changes.
    const frameRefCbs = useRef<Map<string, (el: HTMLDivElement | null) => void>>(
      new Map(),
    );
    const frameRefFor = useCallback((path: string) => {
      let cb = frameRefCbs.current.get(path);
      if (!cb) {
        cb = (el: HTMLDivElement | null) => {
          const prev = frameRef.current.get(path);
          if (prev && prev !== el) frameObserverRef.current?.unobserve(prev);
          if (el) {
            frameRef.current.set(path, el);
            frameObserverRef.current?.observe(el);
          } else {
            frameRef.current.delete(path);
          }
        };
        frameRefCbs.current.set(path, cb);
      }
      return cb;
    }, []);

    // Per-path-stable body ref, same reasoning as frameRefFor: a fresh ref
    // callback each render would defeat the row memo and thrash frameBodyRef.
    // A body unmounting (its row scrolled out of reach) hands its editor back
    // first, so no editor is left inside a detached subtree.
    const frameBodyRefCbs = useRef<Map<string, (el: HTMLDivElement | null) => void>>(
      new Map(),
    );
    const frameBodyRefFor = useCallback(
      (path: string) => {
        let cb = frameBodyRefCbs.current.get(path);
        if (!cb) {
          cb = (el: HTMLDivElement | null) => {
            if (el) {
              frameBodyRef.current.set(path, el);
              return;
            }
            frameBodyRef.current.delete(path);
            const slot = slotsRef.current.find((s) => s.path === path);
            if (slot) parkSlot(slot);
          };
          frameBodyRefCbs.current.set(path, cb);
        }
        return cb;
      },
      [parkSlot],
    );

    const images = useMemo(
      () => ({ root: projectRoot, mode, base: baseBranch, head }),
      [projectRoot, mode, baseBranch, head],
    );

    // Ahead of the view state for the one render after the file list changes.
    const shown = viewRef.current;
    return (
      <div
        ref={scrollRef}
        className="h-full w-full overflow-y-auto"
        style={{ overflowAnchor: "none" }}
      >
        <div ref={holdingRef} aria-hidden className="hidden" />
        {files.length > 0 && <div ref={leadRef}>{lead}</div>}
        {files.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-secondary)] text-[var(--text-muted)]">
              <LayersIcon />
            </div>
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Nothing to review
            </p>
          </div>
        ) : (
          <div
            style={{
              paddingTop: layoutRef.current.top(shown.first) - layoutRef.current.top(0),
              paddingBottom: layoutRef.current.total() - layoutRef.current.top(shown.last + 1),
            }}
          >
            {files.slice(shown.first, shown.last + 1).map((file) => (
              <DiffPoolRow
                key={`${mode}-${file.path}`}
                path={file.path}
                status={file.status}
                oldPath={file.oldPath}
                mode={mode}
                images={images}
                excluded={selected ? !selected.has(file.path) : false}
                viewed={viewed?.has(file.path) ?? false}
                changedSinceViewed={changedSinceViewed?.has(file.path) ?? false}
                store={rowStore}
                frameRef={frameRefFor(file.path)}
                bodyRef={frameBodyRefFor(file.path)}
                onSave={onSaveRow}
                onResolve={onResolveRow}
                onRetry={onRetryRow}
                onToggleViewed={onToggleViewed && onToggleViewedRow}
              />
            ))}
          </div>
        )}
      </div>
    );
  },
);

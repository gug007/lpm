import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type * as monacoNs from "monaco-editor";
import { isPullNotes } from "../../pullReview";
import type { ReviewComment } from "../../reviewComments";
import { useReviewComments } from "../../store/reviewComments";
import { commentLine } from "./commentLine";
import { DiffLineComment } from "./DiffLineComment";
import { inDiff } from "./diffHunks";
import { unifiedSpot } from "./unifiedSpot";

type Monaco = typeof monacoNs;
type CodeEditor = monacoNs.editor.ICodeEditor;
type Side = ReviewComment["side"];

// Until the box is measured: about an open box's height.
const FIRST_HEIGHT = 96;

// Before the removed lines a unified diff draws after the same line, which keep
// Monaco's default order. Above the change rather than under its removed lines,
// a box keeps the old side's line numbers beside those lines: Monaco lines the
// two sides up by the line a box comes after.
const ABOVE_REMOVED = 9999;

// Events a box keeps to itself: the editor around it would otherwise take the
// click as placing its caret, and run its own shortcuts on the keys typed.
const KEPT_EVENTS = ["mousedown", "pointerdown", "mouseup", "click", "dblclick", "contextmenu", "keydown", "keyup", "keypress"];

interface Spot {
  editor: CodeEditor;
  after: number;
  ordinal?: number;
}

interface Zone {
  editor: CodeEditor;
  id: string;
  // Where it is drawn, to tell when the view moved it.
  at: string;
  root: Root;
  observer: ResizeObserver;
  resized: monacoNs.IDisposable;
}

// Line comments on one file's diff: a + in the gutter of the line under the
// pointer starts one (on the selected lines, when the click is in them), and
// each comment draws as a box under its last line. Disposing takes the boxes
// down and leaves the comments in the store, for the next editor on the file.
export function attachLineComments(
  monaco: Monaco,
  diff: monacoNs.editor.IStandaloneDiffEditor,
  project: string,
  path: string,
): monacoNs.IDisposable {
  const { MouseTargetType } = monaco.editor;
  const pointable = new Set([
    MouseTargetType.GUTTER_GLYPH_MARGIN,
    MouseTargetType.GUTTER_LINE_NUMBERS,
    MouseTargetType.GUTTER_LINE_DECORATIONS,
    MouseTargetType.CONTENT_TEXT,
    MouseTargetType.CONTENT_EMPTY,
  ]);
  const editors: Record<Side, CodeEditor> = { new: diff.getModifiedEditor(), old: diff.getOriginalEditor() };
  const subs: monacoNs.IDisposable[] = [];
  const zones = new Map<string, Zone>();

  const forPull = isPullNotes(project);
  const takes = (side: Side, first: number, last = first) =>
    !forPull || inDiff(diff.getLineChanges(), side, first, last);
  // GitHub takes a note on the old side only for a removed line; on any other,
  // it goes on the line it became.
  const onNewSide = (line: number) => {
    const at = unifiedSpot(diff.getLineChanges() ?? [], line);
    return at.removed ? null : at.after;
  };

  const start = (clicked: Side, line: number, sel: monacoNs.Selection | null) => {
    let side = clicked;
    let at = line;
    let first = at;
    let last = at;
    if (sel && !sel.isEmpty()) {
      const end = sel.endColumn === 1 && sel.endLineNumber > sel.startLineNumber ? sel.endLineNumber - 1 : sel.endLineNumber;
      if (at >= sel.startLineNumber && at <= end) {
        first = sel.startLineNumber;
        last = end;
      }
    }
    if (forPull && side === "old") {
      const now = onNewSide(last);
      if (now !== null) {
        first = onNewSide(first) ?? now;
        last = now;
        at = onNewSide(at) ?? now;
        side = "new";
      }
    }
    if (!takes(side, first, last)) first = last = at;
    const model = editors[side].getModel();
    if (!model || !takes(side, first, last)) return;
    const code = model.getValueInRange(new monaco.Range(first, 1, last, model.getLineMaxColumn(last)));
    useReviewComments.getState().start(project, { path, side, line: first, endLine: last > first ? last : undefined, code });
  };

  // The + needs the glyph margin, which a diff editor leaves off on its new side.
  // There Monaco puts a revert arrow at the right of a change's first line, and
  // the margin widens by a slot for each one a line uses: the + keeps its own
  // slot from the start, so the code doesn't move when it shows.
  editors.new.updateOptions({ glyphMargin: true });
  const lane = monaco.editor.GlyphMarginLane.Left;
  const slot = editors.new.createDecorationsCollection([
    {
      range: new monaco.Range(1, 1, 1, 1),
      options: { glyphMarginClassName: "lpm-comment-lane", glyphMargin: { position: lane, persistLane: true } },
    },
  ]);
  subs.push({ dispose: () => slot.clear() });
  for (const side of ["new", "old"] as const) {
    const editor = editors[side];
    const hover = editor.createDecorationsCollection();
    let shown = 0;
    let pressed: { line: number; sel: monacoNs.Selection | null } | null = null;
    const show = (under: number) => {
      const line = under && takes(side, under) ? under : 0;
      if (line === shown) return;
      shown = line;
      hover.set(
        line
          ? [
              {
                range: new monaco.Range(line, 1, line, 1),
                options: { glyphMarginClassName: "lpm-comment-add", glyphMargin: { position: lane } },
              },
            ]
          : [],
      );
    };
    subs.push(
      editor.onMouseMove((e) => show(pointable.has(e.target.type) && e.target.position ? e.target.position.lineNumber : 0)),
      editor.onMouseLeave(() => show(0)),
      // Opened on release: the editor takes the keyboard on press, and would
      // take it back from a box opened then.
      editor.onMouseDown((e) => {
        const glyph = e.target.type === MouseTargetType.GUTTER_GLYPH_MARGIN && e.target.position;
        pressed = glyph ? { line: glyph.lineNumber, sel: editor.getSelection() } : null;
      }),
      editor.onMouseUp((e) => {
        const down = pressed;
        pressed = null;
        const glyph = e.target.type === MouseTargetType.GUTTER_GLYPH_MARGIN && e.target.position;
        if (down && glyph && glyph.lineNumber === down.line) start(side, down.line, down.sel);
      }),
      { dispose: () => hover.clear() },
    );
  }

  // A unified diff shows the old side as only its line numbers, so there an old
  // line's box goes in the new side, where that line shows.
  const unified = () => {
    const { width, contentLeft } = editors.old.getLayoutInfo();
    return width <= contentLeft;
  };
  const spotOf = (c: ReviewComment): Spot | null => {
    const lineIn = (model: monacoNs.editor.ITextModel) =>
      commentLine(c, model.getLineCount(), (line) => model.getLineContent(line));
    if (c.side === "old" && unified()) {
      const changes = diff.getLineChanges();
      const old = editors.old.getModel();
      const model = editors.new.getModel();
      if (!changes || !old || !model) return null;
      const at = unifiedSpot(changes, lineIn(old));
      return {
        editor: editors.new,
        after: Math.min(at.after, model.getLineCount()),
        ordinal: at.removed ? ABOVE_REMOVED : undefined,
      };
    }
    const editor = editors[c.side];
    const model = editor.getModel();
    if (!model) return null;
    return { editor, after: lineIn(model) };
  };
  const spotKey = (s: Spot) => `${s.editor === editors.new ? "new" : "old"}:${s.after}:${s.ordinal ?? ""}`;

  const add = (c: ReviewComment, spot: Spot) => {
    const { editor } = spot;
    const domNode = document.createElement("div");
    const box = document.createElement("div");
    box.className = "lpm-comment-zone";
    domNode.appendChild(box);
    for (const type of KEPT_EVENTS) domNode.addEventListener(type, (e) => e.stopPropagation());
    const zone: monacoNs.editor.IViewZone = {
      afterLineNumber: spot.after,
      ordinal: spot.ordinal,
      heightInPx: FIRST_HEIGHT,
      domNode,
    };
    let id = "";
    editor.changeViewZones((a) => {
      id = a.addZone(zone);
    });
    const fit = () => {
      box.style.width = `${editor.getLayoutInfo().contentWidth}px`;
    };
    fit();
    const resized = editor.onDidLayoutChange(fit);
    const root = createRoot(box);
    root.render(createElement(DiffLineComment, { project, id: c.id }));
    const observer = new ResizeObserver(() => {
      const h = Math.ceil(box.offsetHeight);
      if (!h || h === zone.heightInPx) return;
      zone.heightInPx = h;
      editor.changeViewZones((a) => a.layoutZone(id));
    });
    observer.observe(box);
    zones.set(c.id, { editor, id, at: spotKey(spot), root, observer, resized });
  };

  const drop = (key: string) => {
    const z = zones.get(key);
    if (!z) return;
    zones.delete(key);
    z.observer.disconnect();
    z.resized.dispose();
    z.editor.changeViewZones((a) => a.removeZone(z.id));
    // Often called from the box's own click: React can't unmount a root mid-event.
    window.setTimeout(() => z.root.unmount(), 0);
  };

  const sync = () => {
    const mine = (useReviewComments.getState().byProject[project] ?? []).filter((c) => c.path === path);
    const ids = new Set(mine.map((c) => c.id));
    for (const key of [...zones.keys()]) if (!ids.has(key)) drop(key);
    for (const c of mine) {
      const spot = spotOf(c);
      const at = spot && spotKey(spot);
      if (zones.get(c.id)?.at === at) continue;
      drop(c.id);
      if (spot) add(c, spot);
    }
  };
  sync();
  // Switching between split and unified resizes the old side; an edit can move
  // where its lines show.
  subs.push(editors.old.onDidLayoutChange(sync), diff.onDidUpdateDiff(sync));
  const unsubscribe = useReviewComments.subscribe((s, prev) => {
    if (s.byProject[project] !== prev.byProject[project]) sync();
  });

  return {
    dispose: () => {
      unsubscribe();
      subs.forEach((s) => s.dispose());
      for (const key of [...zones.keys()]) drop(key);
    },
  };
}

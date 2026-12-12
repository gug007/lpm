import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type * as monacoNs from "monaco-editor";
import type { ReviewComment } from "../../reviewComments";
import { useReviewComments } from "../../store/reviewComments";
import { DiffLineComment } from "./DiffLineComment";

type Monaco = typeof monacoNs;
type CodeEditor = monacoNs.editor.ICodeEditor;
type Side = ReviewComment["side"];

// Until the box is measured: about an open box's height.
const FIRST_HEIGHT = 96;

// Events a box keeps to itself: the editor around it would otherwise take the
// click as placing its caret, and run its own shortcuts on the keys typed.
const KEPT_EVENTS = ["mousedown", "pointerdown", "mouseup", "click", "dblclick", "contextmenu", "keydown", "keyup", "keypress"];

interface Zone {
  editor: CodeEditor;
  id: string;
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

  const start = (side: Side, editor: CodeEditor, at: number, sel: monacoNs.Selection | null) => {
    const model = editor.getModel();
    if (!model) return;
    let first = at;
    let last = at;
    if (sel && !sel.isEmpty()) {
      const end = sel.endColumn === 1 && sel.endLineNumber > sel.startLineNumber ? sel.endLineNumber - 1 : sel.endLineNumber;
      if (at >= sel.startLineNumber && at <= end) {
        first = sel.startLineNumber;
        last = end;
      }
    }
    const code = model.getValueInRange(new monaco.Range(first, 1, last, model.getLineMaxColumn(last)));
    useReviewComments.getState().start(project, { path, side, line: first, endLine: last > first ? last : undefined, code });
  };

  // The + needs the glyph margin, which a diff editor leaves off on its new side.
  editors.new.updateOptions({ glyphMargin: true });
  for (const side of ["new", "old"] as const) {
    const editor = editors[side];
    const hover = editor.createDecorationsCollection();
    let shown = 0;
    let pressed: { line: number; sel: monacoNs.Selection | null } | null = null;
    const show = (line: number) => {
      if (line === shown) return;
      shown = line;
      hover.set(
        line ? [{ range: new monaco.Range(line, 1, line, 1), options: { glyphMarginClassName: "lpm-comment-add" } }] : [],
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
        if (down && glyph && glyph.lineNumber === down.line) start(side, editor, down.line, down.sel);
      }),
      { dispose: () => hover.clear() },
    );
  }

  const add = (c: ReviewComment) => {
    const editor = editors[c.side];
    const model = editor.getModel();
    if (!model) return;
    const domNode = document.createElement("div");
    const box = document.createElement("div");
    box.className = "lpm-comment-zone";
    domNode.appendChild(box);
    for (const type of KEPT_EVENTS) domNode.addEventListener(type, (e) => e.stopPropagation());
    const zone: monacoNs.editor.IViewZone = {
      afterLineNumber: Math.min(c.endLine ?? c.line ?? model.getLineCount(), model.getLineCount()),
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
    zones.set(c.id, { editor, id, root, observer, resized });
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
    for (const c of mine) if (!zones.has(c.id)) add(c);
  };
  sync();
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

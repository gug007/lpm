import { useEffect, useMemo, useRef, useState } from "react";
import type * as monacoNs from "monaco-editor";
import { setupMonaco } from "../../monaco-setup";
import {
  DEFAULT_MONACO_FONT_SIZE,
  MONACO_FONT_FAMILY,
  currentMonacoTheme,
  defineMonacoThemes,
  observeMonacoTheme,
} from "../../monaco-theme";
import { useSettingsStore } from "../../store/settings";
import { wrapOptions } from "../review/diffEditorOptions";
import { ONLY_WHITESPACE, onlyWhitespaceChanged, useDiffWhitespace } from "../review/diffWhitespace";
import { disposeDiffEditor } from "../review/disposeDiffEditor";
import { syncModelText } from "../review/modelText";
import { makeDiffModels, type DiffModels } from "../review/reviewSource";
import { showWholeFileChange, wholeFileChange, type WholeFileChange } from "../review/wholeFileChange";

interface FilesDiffEditorProps {
  path: string;
  original: string;
  value: string;
  onChange: (text: string) => void;
  onSave: () => void;
  readOnly: boolean;
  wordWrap?: boolean;
  // Two halves at any width, for a pair with a label over each.
  evenSplit?: boolean;
}

// The open file against HEAD, the way the git view opens it. The right side
// is the same buffer the plain editor edits, so saving and conflicts stay one
// path.
export function FilesDiffEditor({
  path,
  original,
  value,
  onChange,
  onSave,
  readOnly,
  wordWrap = false,
  evenSplit = false,
}: FilesDiffEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<monacoNs.editor.IStandaloneDiffEditor | null>(null);
  const modelsRef = useRef<DiffModels | null>(null);
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSave);
  const lastEmittedRef = useRef(value);
  const suppressRef = useRef(false);
  // A new or deleted file reads as one full-width column, like in the stack.
  const syncWholeRef = useRef<() => void>(() => {});
  const [ready, setReady] = useState(false);
  const fontSize = useSettingsStore((s) => s.editorFontSize) || DEFAULT_MONACO_FONT_SIZE;
  const fontSizeRef = useRef(fontSize);
  fontSizeRef.current = fontSize;

  // A comparison to choose by leaves nothing out.
  const hideWhitespace = useDiffWhitespace((s) => s.hidden) && !evenSplit;
  const hideWhitespaceRef = useRef(hideWhitespace);
  hideWhitespaceRef.current = hideWhitespace;
  const onlyWhitespace = useMemo(
    () => hideWhitespace && onlyWhitespaceChanged(original, value),
    [hideWhitespace, original, value],
  );

  onChangeRef.current = onChange;
  onSaveRef.current = onSave;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const monaco = setupMonaco();
    defineMonacoThemes(monaco);
    const models = makeDiffModels(monaco, "working", path, original, value);
    modelsRef.current = models;
    lastEmittedRef.current = value;

    const editor = monaco.editor.createDiffEditor(host, {
      theme: currentMonacoTheme(),
      automaticLayout: true,
      originalEditable: false,
      readOnly,
      renderSideBySide: true,
      useInlineViewWhenSpaceIsLimited: !evenSplit,
      enableSplitViewResizing: !evenSplit,
      ...wrapOptions(wordWrap),
      ignoreTrimWhitespace: hideWhitespaceRef.current,
      hideUnchangedRegions: { enabled: true },
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      stickyScroll: { enabled: false },
      fontSize: fontSizeRef.current,
      fontFamily: MONACO_FONT_FAMILY,
      lineNumbers: "on",
      renderOverviewRuler: false,
      scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
      fixedOverflowWidgets: true,
    });
    // Monaco never disposes a view model it builds from bare models, which leaves
    // its diff running after teardown, so this editor owns one.
    const viewModel = editor.createViewModel(models);
    editor.setModel(viewModel);
    editorRef.current = editor;
    let whole: WholeFileChange | undefined;
    syncWholeRef.current = () => {
      const next = wholeFileChange(models);
      if (next === whole) return;
      whole = next;
      showWholeFileChange(editor, host, next, true);
    };
    syncWholeRef.current();

    const modified = editor.getModifiedEditor();
    const sub = models.modified.onDidChangeContent(() => {
      syncWholeRef.current();
      if (suppressRef.current) return;
      const text = models.modified.getValue();
      lastEmittedRef.current = text;
      onChangeRef.current(text);
    });
    modified.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      onSaveRef.current();
    });

    // The macOS Edit menu eats ⌘Z/⌘⇧Z before keydown; they arrive as native
    // history edits, which would bypass Monaco's undo stack.
    const beforeInput = (e: Event) => {
      const inputType = (e as InputEvent).inputType;
      if (inputType !== "historyUndo" && inputType !== "historyRedo") return;
      e.preventDefault();
      e.stopPropagation();
      modified.trigger("menu", inputType === "historyUndo" ? "undo" : "redo", null);
    };
    host.addEventListener("beforeinput", beforeInput, true);

    const disposeTheme = observeMonacoTheme(monaco);
    setReady(true);

    return () => {
      setReady(false);
      disposeTheme();
      host.removeEventListener("beforeinput", beforeInput, true);
      sub.dispose();
      disposeDiffEditor(editor, viewModel);
      models.original.dispose();
      models.modified.dispose();
      editorRef.current = null;
      modelsRef.current = null;
      syncWholeRef.current = () => {};
    };
    // The models live as long as the file does; the props are synced below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  useEffect(() => {
    if (!ready || value === lastEmittedRef.current) return;
    const model = modelsRef.current?.modified;
    if (!model) return;
    lastEmittedRef.current = value;
    suppressRef.current = true;
    syncModelText(model, value);
    suppressRef.current = false;
  }, [value, ready]);

  useEffect(() => {
    if (!ready) return;
    const model = modelsRef.current?.original;
    if (model) syncModelText(model, original);
    syncWholeRef.current();
  }, [original, ready]);

  useEffect(() => {
    if (!ready) return;
    editorRef.current?.updateOptions({ readOnly });
  }, [readOnly, ready]);

  useEffect(() => {
    if (ready) editorRef.current?.updateOptions(wrapOptions(wordWrap));
  }, [wordWrap, ready]);

  useEffect(() => {
    if (ready) editorRef.current?.updateOptions({ ignoreTrimWhitespace: hideWhitespace });
  }, [hideWhitespace, ready]);

  useEffect(() => {
    if (ready) editorRef.current?.updateOptions({ fontSize });
  }, [fontSize, ready]);

  return (
    <div className="flex h-full flex-col">
      {onlyWhitespace && (
        <p role="status" className="shrink-0 px-4 py-1.5 text-[11px] text-[var(--text-muted)]">
          {ONLY_WHITESPACE}
        </p>
      )}
      <div ref={hostRef} data-text-scope="" className="min-h-0 w-full flex-1" />
    </div>
  );
}

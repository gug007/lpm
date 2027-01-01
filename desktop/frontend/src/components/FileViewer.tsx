import { useRef } from "react";
import { useContentZoom } from "../hooks/useContentZoom";
import { useEditorZoom } from "../hooks/useEditorZoom";
import { useEventListener } from "../hooks/useEventListener";
import { FileReadingPlayer } from "./FileReadingPlayer";
import { FileViewerCompactHeader } from "./FileViewerCompactHeader";
import { FileViewerContent } from "./FileViewerContent";
import { FileViewerHeader } from "./FileViewerHeader";
import { ImageStepArrows } from "./ImageStepArrows";
import { MINI_AUDIO, miniSize, type FileViewerLayout } from "./fileViewerLayout";
import { isSourceImage } from "./fileMedia";
import { canDownloadFrom, downloadFile } from "./files/downloadFile";
import { isMarkdownPath } from "./files/useFileView";
import { isHtmlPath } from "./htmlPreview";
import { useImagePreview } from "./imagePreview";
import { useMediaPreview } from "./mediaPreview";
import { PageReaderContext } from "./pageReader";
import { usePdfPreview } from "./pdfPreview";
import { DiffConflictBanner } from "./review/DiffConflictBanner";
import { coveredByLayer } from "./ui/layers";
import { useFileReading } from "./useFileReading";
import { useFileViewerFile } from "./useFileViewerFile";
import { useHostFile } from "./useHostFile";
import { useFileViewerView } from "./useFileViewerView";
import type { ImageSteps } from "./useImageSteps";
import { arrowStep, matchesChord } from "../keys";
import { basename } from "../path";
import { useAppStore } from "../store/app";

const CLOSE_CHORD = { key: "w", meta: true };
const TEXT_ZOOM_KEY = "lpm.file-viewer-zoom";

// Monaco's own popups (find, palette, go to line, context menu) take Escape
// first; with none open it reaches the dialog and closes it.
const MONACO_UI = ".monaco-editor, .quick-input-widget, .context-view, .monaco-menu-container";

// Where ← and → already move something: a caret, or Monaco.
const TAKES_ARROWS = `input, textarea, select, [contenteditable]:not([contenteditable="false"]), ${MONACO_UI}`;

function plainArrow(e: KeyboardEvent): -1 | 1 | 0 {
  if (e.target instanceof Element && e.target.closest(TAKES_ARROWS)) return 0;
  return arrowStep(e);
}

interface FileViewerProps {
  absPath: string;
  line: number;
  col: number;
  projectRoot: string;
  onHost?: boolean;
  // Open on the diff where there is one.
  diff?: boolean;
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  // Minimize and dock are offered only when the host lays the viewer out.
  layout?: FileViewerLayout;
  // The other images in this image's folder, and how to show one.
  steps?: ImageSteps | null;
  onClose: () => void;
}

// One file in the viewer, read-only until Edit. Mounted per file, so opening
// another one (a Markdown link) starts from a clean slate.
export function FileViewer({
  absPath,
  line,
  col,
  projectRoot,
  onHost,
  diff,
  editing,
  onEditingChange,
  layout,
  steps,
  onClose,
}: FileViewerProps) {
  const mode = layout?.mode ?? "open";
  const file = useFileViewerFile(absPath, projectRoot, onHost);
  const { buffer } = file;
  const host = useHostFile(projectRoot, file.root, file.rel);
  const hostFile = host?.file ?? null;
  const svg = file.kind === "image" && isSourceImage(absPath);
  const html = isHtmlPath(absPath);
  const textView = useFileViewerView({
    line,
    renders: svg || html || isMarkdownPath(absPath),
    hasText: file.text,
    hasDiff: file.original !== null,
    deleted: file.deleted,
    ready: !file.loading,
    diff,
  });

  const showImage = file.kind === "image" && (!svg || (!editing && textView.view === "preview"));
  const showVideo = file.kind === "video";
  const showAudio = file.kind === "audio";
  const showPdf = file.kind === "pdf";
  const image = useImagePreview(absPath, showImage, hostFile);
  const playback = useMediaPreview(absPath, showVideo ? "video" : showAudio ? "audio" : null, !!hostFile);
  const pdf = usePdfPreview(absPath, showPdf, hostFile);
  // The previews whose zoom the header drives.
  const zoomed = showImage ? image : showPdf ? pdf : null;
  const playing = showVideo || showAudio;
  const media = !!zoomed || playing;
  const previewing = !editing && !media && textView.view === "preview";
  // A page sizes its own text, and keys pressed in it stay in its frame.
  const zoomsText = previewing && !html;
  const inEditor =
    !file.loading &&
    !media &&
    !previewing &&
    (textView.view === "diff" ? file.original !== null : file.text);
  const nav = showImage && !editing ? (steps ?? null) : null;
  const position = nav ? `${nav.position} / ${nav.total}` : null;
  const textZoom = useContentZoom(zoomsText, TEXT_ZOOM_KEY);
  const editorZoom = useEditorZoom(inEditor);
  const { reading, reader } = useFileReading(absPath, mode === "open" && !editing);
  const frame = useRef<HTMLDivElement>(null);

  const meta = zoomed?.meta ?? (playing ? playback.meta : null);
  const mini =
    mode !== "minimized"
      ? null
      : showAudio
        ? MINI_AUDIO
        : miniSize(showVideo ? playback.size : showImage ? image.natural : null, showVideo || showImage);
  const frameStyle = mini
    ? { width: mini.w, height: mini.h }
    : mode === "docked"
      ? { width: layout?.dockWidth }
      : undefined;

  const downloads = useAppStore((s) =>
    canDownloadFrom(
      file.root,
      s.projects.find((p) => p.root === projectRoot),
    ),
  );
  const canEdit = file.text && !!buffer.file?.writable && !playing && !(showImage && !svg);
  const dirty = buffer.draft !== null;

  const startEdit = () => {
    if (textView.view === "preview") textView.select("source");
    onEditingChange(true);
  };
  // Dropping an edit that ran into a newer write shows that write, not the
  // text the edit started from.
  const cancelEdit = () => {
    if (buffer.conflict) void buffer.resolveConflict("theirs");
    else if (buffer.file) buffer.setDraft(buffer.file.baseline);
    onEditingChange(false);
  };
  const save = async () => {
    if (await buffer.save()) onEditingChange(false);
  };

  // Capture phase on window so we beat xterm's keydown handler, which calls
  // stopPropagation on keys it consumes. ⌘W closes the viewer rather than the
  // terminal tab underneath it. Minimized or docked, the keys are the app's.
  useEventListener(
    "keydown",
    (e) => {
      if (matchesChord(e, CLOSE_CHORD)) {
        e.preventDefault();
        e.stopPropagation();
        if (!editing) onClose();
        return;
      }
      const arrow = nav ? plainArrow(e) : 0;
      if (nav && arrow) {
        e.preventDefault();
        e.stopPropagation();
        // A held arrow would start a full read of every image it passes.
        const to = e.repeat ? null : arrow < 0 ? nav.prev : nav.next;
        if (to) nav.go(to);
        return;
      }
      if (e.key !== "Escape" || editing) return;
      // Escape out of a fullscreen video belongs to the webview; closing the
      // modal here would leave the app stuck fullscreen.
      if (document.fullscreenElement) return;
      // An open menu takes Escape itself.
      if (coveredByLayer(frame.current)) return;
      if (e.target instanceof Element && e.target.closest(MONACO_UI)) return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    },
    window,
    mode === "open",
    true,
  );

  return (
    <div
      ref={frame}
      style={frameStyle}
      className={
        mode === "open"
          ? "flex h-[90vh] w-[min(1480px,calc(100vw-32px))] flex-col"
          : `relative flex flex-col ${mode === "docked" ? "h-full" : ""}`
      }
    >
      {layout && mode !== "open" ? (
        <FileViewerCompactHeader
          absPath={absPath}
          hostName={host?.name}
          meta={meta}
          position={position}
          read={reading}
          mode={mode}
          onModeChange={layout.onModeChange}
          onClose={onClose}
        />
      ) : (
        <FileViewerHeader
          absPath={absPath}
          label={file.label}
          hostName={host?.name}
          line={line}
          col={col}
          meta={meta}
          position={position}
          statusLabel={file.statusLabel}
          views={
            textView.options
              ? { value: textView.view, options: textView.options, onChange: textView.select }
              : null
          }
          zoom={zoomed?.zoom ?? (zoomsText ? textZoom : inEditor ? editorZoom : null)}
          read={reading}
          edit={{
            editing,
            canEdit,
            dirty,
            saving: buffer.saving,
            onEdit: startEdit,
            onCancel: cancelEdit,
            onSave: () => void save(),
          }}
          onDownload={downloads ? () => void downloadFile(file.root, file.rel) : undefined}
          onMinimize={layout && (() => layout.onModeChange("minimized"))}
          onDock={layout && (() => layout.onModeChange("docked"))}
          onClose={onClose}
        />
      )}
      {buffer.conflict && (
        <DiffConflictBanner
          path={buffer.conflict.path}
          onOverwrite={() => void buffer.resolveConflict("overwrite")}
          onUseTheirs={() => void buffer.resolveConflict("theirs")}
          onDismiss={() => void buffer.resolveConflict("dismiss")}
        />
      )}
      <div
        ref={zoomed?.zoom.surfaceRef}
        className="group/stage relative min-h-0 flex-1 overflow-hidden bg-[var(--bg-primary)]"
      >
        <PageReaderContext value={reader}>
          <FileViewerContent
            absPath={absPath}
            projectRoot={projectRoot}
            host={hostFile}
            line={line}
            col={col}
            view={editing && textView.view === "preview" ? "source" : textView.view}
            loading={file.loading}
            error={file.error}
            file={buffer.file}
            value={buffer.value}
            original={file.original}
            deleted={file.deleted}
            editing={editing}
            image={showImage ? image : null}
            video={showVideo ? playback : null}
            audio={showAudio ? playback : null}
            pdf={showPdf ? pdf : null}
            compact={mode === "minimized"}
            textZoom={textZoom}
            onChange={buffer.setDraft}
            onSave={() => void save()}
          />
        </PageReaderContext>
        {reading && <FileReadingPlayer file={reading} name={basename(absPath)} />}
        {nav && <ImageStepArrows steps={nav} compact={mode === "minimized"} />}
      </div>
      {layout && mode === "docked" && (
        <div
          onMouseDown={layout.onDockResizeStart}
          aria-hidden
          className="absolute inset-y-0 -left-1.5 z-10 w-3 cursor-col-resize before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2 hover:before:bg-[var(--accent-cyan)]/30 active:before:bg-[var(--accent-cyan)]/50"
        />
      )}
    </div>
  );
}

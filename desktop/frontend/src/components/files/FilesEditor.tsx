import type { ComponentProps } from "react";
import { uriPath } from "../../path";
import type { HostFile } from "../../sshProjects";
import { formatBytes } from "../../syncApi";
import { AudioFileView } from "../AudioFileView";
import { GeneratedMedia } from "../GeneratedMedia";
import { FolderIcon } from "../icons";
import { ImageFileView } from "../ImageFileView";
import { MonacoEditor, type EditorTarget } from "../MonacoEditor";
import { PdfFileView } from "../PdfFileView";
import { VideoFileView } from "../VideoFileView";
import { isSourceImage, mediaKind } from "../fileMedia";
import { useImagePreview } from "../imagePreview";
import { useMediaPreview } from "../mediaPreview";
import { usePdfPreview } from "../pdfPreview";
import { BinaryFilePlaceholder } from "../review/BinaryFilePlaceholder";
import { ImageDiff, type ChangedImage } from "../review/ImageDiff";
import { EmptyState } from "../ui/EmptyState";
import { FileOpenActions } from "./FileOpenActions";
import { FilesDiffEditor } from "./FilesDiffEditor";
import { FilesMissing } from "./FilesMissing";
import { FilesMarkdownPreview, type MarkdownPreviewOptions } from "./FilesMarkdownPreview";
import { isMissingFile } from "./missingFile";
import type { DiffSource } from "./useDiffView";
import type { OpenFile } from "./useFileBuffer";

interface FilesEditorProps {
  focused: boolean;
  file: OpenFile | null;
  value: string;
  absPath: string;
  // Set when the file is on an SSH project's host.
  host: HostFile | null;
  // Set to show the file against HEAD instead of on its own.
  diff: DiffSource | null;
  // Set to show the file as the pictures it was and is.
  images: ChangedImage | null;
  // Set to render the file (Markdown) instead of editing its source.
  markdown: MarkdownPreviewOptions | null;
  onChange: (text: string) => void;
  onSave: () => void;
  wordWrap: boolean;
  // Looks the open file up by name, once it is gone from where it was.
  onFind: () => void;
  onEditorReady?: ComponentProps<typeof MonacoEditor>["onReady"];
  onClose: () => void;
  // A spot to put the cursor on, in the file at `path`.
  jump?: FileJump | null;
}

export interface FileJump extends EditorTarget {
  path: string;
}

const LOADING = (
  <div className="flex h-full items-center justify-center text-[11px] text-[var(--text-muted)]">
    Loading…
  </div>
);

// Here, where files are edited, an SVG opens as the source it is.
function mediaOf(path: string | null) {
  return path && !isSourceImage(path) ? mediaKind(path) : null;
}

export function FilesEditor({
  focused,
  file,
  value,
  absPath,
  host,
  diff,
  images,
  markdown,
  onChange,
  onSave,
  wordWrap,
  onFind,
  onEditorReady,
  onClose,
  jump = null,
}: FilesEditorProps) {
  const media = mediaOf(file?.path ?? null);
  // A preview stays decoded while its tab is hidden; a tab comes back often.
  const preview = useImagePreview(absPath, media === "image" && !images, host, focused);
  const playback = useMediaPreview(absPath, media === "video" || media === "audio" ? media : null, !!host);
  const pdf = usePdfPreview(absPath, media === "pdf", host, focused);

  if (!file) {
    return (
      <div className="flex h-full items-center justify-center">
        <EmptyState
          icon={<FolderIcon />}
          title="Select a file"
          body="Pick one from the tree, or filter by name or path."
        />
      </div>
    );
  }
  if (file.loading) return LOADING;
  if (images) return <ImageDiff key={file.path} {...images} fill />;
  if (diff) {
    const { head, deleted } = diff;
    if (head.status === "loading") return LOADING;
    if (head.status === "error") {
      return <BinaryFilePlaceholder path={file.path} message={head.message} />;
    }
    // A deleted file has nothing on disk to read; its diff is HEAD against
    // nothing. Anything else needs readable text on both sides.
    const textual = deleted || (!file.error && !file.binary && !file.tooLarge);
    if (head.status === "ready" && textual) {
      return (
        <FilesDiffEditor
          path={file.path}
          original={head.original}
          value={deleted ? "" : value}
          onChange={onChange}
          onSave={onSave}
          readOnly={deleted || !file.writable}
          wordWrap={wordWrap}
        />
      );
    }
  }
  if (file.error && isMissingFile(file.error)) {
    return <FilesMissing path={file.path} onFind={onFind} onClose={onClose} />;
  }
  if (file.error) return <BinaryFilePlaceholder path={file.path} message={file.error} />;
  if (media === "video") return <VideoFileView path={absPath} video={playback} />;
  if (media === "audio") {
    return (
      <GeneratedMedia absPath={absPath} hidden={!!host}>
        <AudioFileView audio={playback} />
      </GeneratedMedia>
    );
  }
  if (media === "image") {
    return (
      <GeneratedMedia absPath={absPath} hidden={!!host}>
        <div ref={preview.zoom.surfaceRef} className="h-full">
          <ImageFileView preview={preview} />
        </div>
      </GeneratedMedia>
    );
  }
  if (media === "pdf") {
    return (
      <div ref={pdf.zoom.surfaceRef} className="h-full">
        <PdfFileView pdf={pdf} />
      </div>
    );
  }
  if (file.binary) {
    return (
      <BinaryFilePlaceholder path={file.path}>
        <FileOpenActions absPath={absPath} />
      </BinaryFilePlaceholder>
    );
  }
  if (file.tooLarge) {
    return (
      <BinaryFilePlaceholder path={file.path} message={`Too large to open here (${formatBytes(file.size)})`}>
        <FileOpenActions absPath={absPath} />
      </BinaryFilePlaceholder>
    );
  }
  if (markdown) {
    return <FilesMarkdownPreview text={value} path={file.path} hostRoot={host?.root} {...markdown} />;
  }
  const at = jump?.path === file.path ? jump : undefined;
  return (
    <MonacoEditor
      key={file.path}
      value={value}
      onChange={onChange}
      modelUri={`lpm-files://${uriPath(absPath)}`}
      perInstance
      onSave={onSave}
      readOnly={!file.writable}
      wordWrap={wordWrap}
      reveal={at}
      jumpTo={at}
      onReady={onEditorReady}
    />
  );
}

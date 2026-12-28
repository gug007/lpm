import type { ContentZoom } from "../hooks/useContentZoom";
import { uriPath } from "../path";
import type { HostFile } from "../sshProjects";
import { formatBytes } from "../syncApi";
import { AudioFileView } from "./AudioFileView";
import { FileViewerHtml } from "./FileViewerHtml";
import { FileViewerMarkdown } from "./FileViewerMarkdown";
import { GeneratedMedia } from "./GeneratedMedia";
import { ImageFileView } from "./ImageFileView";
import { MonacoEditor } from "./MonacoEditor";
import { PdfFileView } from "./PdfFileView";
import { VideoFileView } from "./VideoFileView";
import { FilesDiffEditor } from "./files/FilesDiffEditor";
import type { OpenFile } from "./files/useFileBuffer";
import { isHtmlPath } from "./htmlPreview";
import type { ImagePreview } from "./imagePreview";
import type { MediaPreview } from "./mediaPreview";
import type { PdfPreview } from "./pdfPreview";
import { BinaryFilePlaceholder } from "./review/BinaryFilePlaceholder";
import type { FileViewerView } from "./useFileViewerView";

interface FileViewerContentProps {
  absPath: string;
  projectRoot: string;
  // Set when the file is on an SSH project's host.
  host: HostFile | null;
  line: number;
  col: number;
  view: FileViewerView;
  loading: boolean;
  error: string | null;
  file: OpenFile | null;
  value: string;
  // HEAD text, set when the file has a diff to show.
  original: string | null;
  deleted: boolean;
  editing: boolean;
  image: ImagePreview | null;
  video: MediaPreview | null;
  audio: MediaPreview | null;
  pdf: PdfPreview | null;
  // Minimized: media fills the small window edge to edge.
  compact: boolean;
  textZoom: ContentZoom;
  onChange: (text: string) => void;
  onSave: () => void;
}

export function FileViewerContent({
  absPath,
  projectRoot,
  host,
  line,
  col,
  view,
  loading,
  error,
  file,
  value,
  original,
  deleted,
  editing,
  image,
  video,
  audio,
  pdf,
  compact,
  textZoom,
  onChange,
  onSave,
}: FileViewerContentProps) {
  if (video) return <VideoFileView path={absPath} video={video} compact={compact} />;
  if (audio) {
    return (
      <GeneratedMedia absPath={absPath} compact={compact} hidden={!!host}>
        <AudioFileView audio={audio} compact={compact} />
      </GeneratedMedia>
    );
  }
  if (image) {
    return (
      <GeneratedMedia absPath={absPath} compact={compact} hidden={!!host}>
        <ImageFileView preview={image} compact={compact} />
      </GeneratedMedia>
    );
  }
  if (pdf) return <PdfFileView pdf={pdf} />;
  if (loading || !file) {
    return (
      <div className="flex h-full items-center justify-center text-[13px] text-[var(--text-muted)]">
        Loading…
      </div>
    );
  }
  if (view === "diff" && original !== null) {
    return (
      <FilesDiffEditor
        path={file.path}
        original={original}
        value={deleted ? "" : value}
        onChange={onChange}
        onSave={onSave}
        readOnly={!editing || deleted || !file.writable}
      />
    );
  }
  if (error) return <BinaryFilePlaceholder path={absPath} message={error} />;
  if (file.binary) return <BinaryFilePlaceholder path={absPath} />;
  if (file.tooLarge) {
    return (
      <BinaryFilePlaceholder
        path={absPath}
        message={`Too large to preview (${formatBytes(file.size)}) — open it in another app`}
      />
    );
  }
  if (view === "preview") {
    if (isHtmlPath(absPath)) return <FileViewerHtml text={value} absPath={absPath} onHost={!!host} />;
    return (
      <FileViewerMarkdown
        text={value}
        absPath={absPath}
        projectRoot={projectRoot}
        onHost={!!host}
        zoom={textZoom}
      />
    );
  }
  return (
    <MonacoEditor
      value={value}
      onChange={onChange}
      modelUri={`lpm-file://${uriPath(absPath)}`}
      perInstance
      onSave={onSave}
      readOnly={!editing}
      reveal={{ line, col }}
    />
  );
}

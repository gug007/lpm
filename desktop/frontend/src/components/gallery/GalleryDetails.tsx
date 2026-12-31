import { AtSign, Copy, FolderOpen, Image, Trash2 } from "lucide-react";
import { agentName } from "../../agentHandoff";
import { trashHint, type GalleryItem } from "../../gallery/galleryModel";
import { costLabel } from "../../generate";
import { PLAIN_COPY } from "../../keys";
import { revealLabel } from "../../machineWords";
import { stripMarker } from "../../peer/markers";
import { trashName } from "../../platform";
import { fullStamp } from "../../relativeTime";
import { formatBytes } from "../../syncApi";
import { copyText, revealInFinder } from "../files/fileActions";
import { formatDuration } from "../mediaPreview";
import { BTN_PRIMARY_TONE } from "../ui/buttons";
import { DETAILS_HEADING } from "./galleryStyles";
import { GalleryVideoParts } from "./GalleryVideoParts";

const ACTION =
  "inline-flex items-center gap-1.5 rounded-md px-1.5 py-[3px] text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";

interface GalleryDetailsProps {
  item: GalleryItem;
  // Width × height, from the log or once the file has loaded.
  size: string | null;
  // Where the open item belongs, as a name; null for a video no request explains.
  projectLabel: string | null;
  video: HTMLVideoElement | null;
  // Where a video's captions load from.
  captions: string | null;
  // Absent on a video, and until the picture can be read.
  onCopyImage: (() => void) | null;
  canMention: boolean;
  // What Use in prompt does, or why it can't yet.
  mentionHint: string;
  onMention: () => void;
  onTrash: () => void;
}

// About the open file: the prompt that made it, how lpm made it, and what can
// be done with it.
export function GalleryDetails({
  item,
  size,
  projectLabel,
  video,
  captions,
  onCopyImage,
  canMention,
  mentionHint,
  onMention,
  onTrash,
}: GalleryDetailsProps) {
  const own: [string, string][] =
    item.kind === "image"
      ? [
          ["Model", item.model],
          ["Size", size ?? ""],
          ["Cost", item.cents > 0 ? costLabel(item.cents) : ""],
        ]
      : [
          ["Made with", item.model || "explaincast"],
          ["Length", formatDuration(item.duration ?? 0)],
          ["Size", size ?? ""],
          ["File size", item.bytes > 0 ? formatBytes(item.bytes) : ""],
        ];
  const facts = [
    ...own,
    ["Asked by", item.agent ? agentName(item.agent) : ""],
    ["Project", projectLabel ?? ""],
    ["Made", item.at > 0 ? fullStamp(item.at) : ""],
  ].filter(([, v]) => v);
  const path = stripMarker(item.path);

  return (
    <aside
      aria-label="About this file"
      className="flex w-[320px] shrink-0 flex-col border-l border-[var(--border)] bg-[var(--bg-primary)] text-[var(--text-primary)]"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-[22px] overflow-y-auto p-[18px]">
        {item.prompt && (
          <section className="flex flex-col gap-2">
            <h2 className={DETAILS_HEADING}>Prompt</h2>
            <p className="whitespace-pre-wrap break-words text-[13px] leading-[1.55]">{item.prompt}</p>
            <button
              type="button"
              onClick={() => void copyText(item.prompt, "Prompt copied")}
              className="self-start rounded-md border border-[var(--border)] px-2 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--bg-active)]"
            >
              Copy prompt
            </button>
          </section>
        )}
        {item.kind === "video" && <GalleryVideoParts chapters={item.chapters} captions={captions} video={video} />}
        {facts.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className={DETAILS_HEADING}>Made with lpm</h2>
            <dl className="flex flex-col gap-1.5 text-[12px]">
              {facts.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-[var(--text-muted)]">{k}</dt>
                  <dd className="min-w-0 text-right tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        <section className="flex flex-col gap-2">
          <h2 className={DETAILS_HEADING}>File</h2>
          <code className="block break-all rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] px-[9px] py-[7px] font-mono text-[11px] leading-normal">
            {path}
          </code>
          <div className="-mx-1.5 flex flex-wrap gap-1">
            {onCopyImage && (
              <button type="button" onClick={onCopyImage} className={ACTION}>
                <Image size={12} />
                Copy image
                <kbd className="font-sans text-[11px] font-normal text-[var(--text-muted)]">{PLAIN_COPY}</kbd>
              </button>
            )}
            <button type="button" onClick={() => void revealInFinder(item.path)} className={ACTION}>
              <FolderOpen size={12} />
              {revealLabel()}
            </button>
            <button type="button" onClick={() => void copyText(path, "Path copied")} className={ACTION}>
              <Copy size={12} />
              Copy path
            </button>
            <button
              type="button"
              onClick={onTrash}
              title={trashHint(item)}
              className={ACTION}
            >
              <Trash2 size={12} />
              {`Move to ${trashName()}`}
            </button>
          </div>
        </section>
      </div>
      <div className="flex flex-col gap-2 border-t border-[var(--border)] px-[18px] pb-4 pt-3.5">
        <button
          type="button"
          onClick={onMention}
          disabled={!canMention}
          className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-[12px] font-medium ${BTN_PRIMARY_TONE} disabled:cursor-default disabled:opacity-40`}
        >
          <AtSign size={13} strokeWidth={2.2} />
          Use in prompt
        </button>
        <p className="text-center text-[11px] leading-[1.45] text-[var(--text-muted)]">{mentionHint}</p>
      </div>
    </aside>
  );
}

import { AtSign, Copy, FolderOpen, Trash2 } from "lucide-react";
import { agentName } from "../../agentHandoff";
import { fileName, formatLength, type GalleryItem } from "../../gallery/galleryModel";
import { money } from "../../generate";
import { revealLabel } from "../../machineWords";
import { stripMarker } from "../../peer/markers";
import { trashName } from "../../platform";
import { fullStamp } from "../../relativeTime";
import { formatBytes } from "../../syncApi";
import { copyText, revealInFinder } from "../files/fileActions";
import { BTN_PRIMARY_TONE } from "../ui/buttons";
import { GalleryChapters } from "./GalleryChapters";
import { DETAILS_ACTION, DETAILS_HEADING } from "./galleryStyles";

interface GalleryDetailsProps {
  item: GalleryItem;
  // Width × height once the file has loaded, when the log didn't say.
  size: string | null;
  // Where the open item belongs, as a name; null for a video no request explains.
  projectLabel: string | null;
  time: number;
  onSeek: (seconds: number) => void;
  // Why the file can't go into a message box yet; null when it can.
  mentionBlocked: string | null;
  mentionInto: string | null;
  onMention: () => void;
  onTrash: () => void;
}

// About the open file: the prompt that made it, how lpm made it, and what can
// be done with it.
export function GalleryDetails({
  item,
  size,
  projectLabel,
  time,
  onSeek,
  mentionBlocked,
  mentionInto,
  onMention,
  onTrash,
}: GalleryDetailsProps) {
  const cost = item.cents > 0 ? (item.cents < 1 ? "under 1¢" : money(item.cents)) : "";
  const shared: [string, string][] = [
    ["Asked by", item.agent ? agentName(item.agent) : ""],
    ["Project", projectLabel ?? ""],
    ["Made", item.at > 0 ? fullStamp(item.at) : ""],
  ];
  const own: [string, string][] =
    item.kind === "image"
      ? [
          ["Model", item.model],
          ["Size", size ?? ""],
          ["Cost", cost],
        ]
      : [
          ["Made with", item.model || "explaincast"],
          ["Length", formatLength(item.duration)],
          ["Size", size ?? ""],
          ["File size", item.bytes > 0 ? formatBytes(item.bytes) : ""],
        ];
  const facts = [...own, ...shared].filter(([, v]) => v);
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
        {item.kind === "video" && item.chapters.length > 0 && (
          <GalleryChapters chapters={item.chapters} time={time} onSeek={onSeek} />
        )}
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
            <button type="button" onClick={() => void revealInFinder(item.path)} className={DETAILS_ACTION}>
              <FolderOpen size={12} />
              {revealLabel()}
            </button>
            <button type="button" onClick={() => void copyText(path, "Path copied")} className={DETAILS_ACTION}>
              <Copy size={12} />
              Copy path
            </button>
            <button
              type="button"
              onClick={onTrash}
              title={item.kind === "video" ? "Moves the video’s folder, with its captions and chapters" : undefined}
              className={DETAILS_ACTION}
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
          disabled={mentionBlocked !== null}
          className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-[12px] font-medium ${BTN_PRIMARY_TONE} disabled:cursor-default disabled:opacity-40`}
        >
          <AtSign size={13} strokeWidth={2.2} />
          Use in prompt
        </button>
        <p className="text-center text-[11px] leading-[1.45] text-[var(--text-muted)]">
          {mentionBlocked ?? `Adds @${fileName(item.path)} to the agent’s message box in ${mentionInto}.`}
        </p>
      </div>
    </aside>
  );
}

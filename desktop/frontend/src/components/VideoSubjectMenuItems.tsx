import type { ReactNode } from "react";
import { FileDiff, GitCommitHorizontal, Map as MapIcon, MonitorPlay, RotateCcw } from "lucide-react";
import { enterHint } from "../shortcutHints";
import { DEFAULT_VIDEO_SUBJECT, type VideoSubject, type VideoSubjectId } from "../videoSubjects";
import { ContextMenuItem } from "./ui/ContextMenuItem";

const ICONS: Record<VideoSubjectId, ReactNode> = {
  recap: <RotateCcw size={13} strokeWidth={1.5} />,
  changes: <FileDiff size={13} strokeWidth={1.5} />,
  commit: <GitCommitHorizontal size={13} strokeWidth={1.5} />,
  project: <MapIcon size={13} strokeWidth={1.5} />,
  demo: <MonitorPlay size={13} strokeWidth={1.5} />,
};

// Send's menu while video is on and the field is empty: each thing a video
// can be about right now, one click from asked for. The one ↵ asks for says so.
export function VideoSubjectMenuItems({ items, onPick }: { items: VideoSubject[]; onPick: (s: VideoSubject) => void }) {
  return (
    <>
      <div className="px-3 pb-0.5 pt-1.5 text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
        Video of
      </div>
      {items.map((s) => (
        <ContextMenuItem
          key={s.id}
          label={s.label}
          description={s.description}
          icon={ICONS[s.id]}
          shortcut={s.id === DEFAULT_VIDEO_SUBJECT ? enterHint() : undefined}
          onClick={() => onPick(s)}
        />
      ))}
    </>
  );
}

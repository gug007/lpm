import { Video } from "lucide-react";
import { forkWhen } from "../../conversation/rowLabels";

// One of the prompts listed from the prompt line: its words and when it was
// sent, the one being read filled.
export function ConversationPromptOption({
  id,
  row,
  label,
  video,
  at,
  reading,
  active,
  onPoint,
  onGo,
}: {
  id: string;
  row: string;
  label: string;
  /** It asked for a video. */
  video: boolean;
  at?: number;
  reading: boolean;
  /** Where the arrows are. */
  active: boolean;
  onPoint: () => void;
  onGo: () => void;
}) {
  const fill = reading ? "bg-[var(--bg-active)]" : active ? "bg-[var(--bg-hover)]" : "";
  return (
    <div
      id={id}
      role="option"
      data-prompt={row}
      data-active={active || undefined}
      aria-selected={active}
      aria-current={reading || undefined}
      title={label}
      onMouseMove={active ? undefined : onPoint}
      onClick={onGo}
      className={`flex w-full min-w-0 cursor-default items-center gap-2 px-3 py-1.5 text-[11px] ${fill} ${
        active || reading ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
      }`}
    >
      {video && <Video size={12} aria-label="Video" className="shrink-0 text-[var(--accent-violet-text)]" />}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {at !== undefined && (
        <span className="shrink-0 text-[10px] tabular-nums text-[var(--text-muted)]">{forkWhen(at)}</span>
      )}
    </div>
  );
}

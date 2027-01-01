import { Pause, Play } from "lucide-react";
import type { ReplyMedia } from "../../../conversation/types";
import { basename } from "../../../path";
import { toggleChatAudio, useChatAudioStore } from "../../../store/chatAudio";
import { clock, useMediaPreview } from "../../mediaPreview";
import { SURFACE, useConversationScope } from "../conversationScope";
import { MediaAudioTrack } from "./MediaAudioTrack";

const TIME = "shrink-0 text-[12px] tabular-nums";

// A sound the reply made: play, a line to go along it, its length, and its name,
// which opens the file. The file isn't read until it plays.
export function MediaAudio({ media }: { media: ReplyMedia }) {
  const { openFile, scroller, projectName, terminalId } = useConversationScope();
  const name = basename(media.path);
  const key = `${media.path}?${media.version ?? ""}`;
  const { src, error } = useMediaPreview(media.path, "audio", false, media.version);
  const failed = useChatAudioStore((s) => s.failed.has(key));
  const playing = useChatAudioStore((s) => s.playing && s.current === key);
  const time = useChatAudioStore((s) => s.tracks[key]?.time ?? 0);
  const heard = useChatAudioStore((s) => s.tracks[key]?.length ?? 0);
  const length = heard || (media.duration ?? 0);
  const problem = media.gone || failed ? "Moved or deleted" : error;
  return (
    <figure className="m-0 flex w-[560px] max-w-full flex-col gap-2">
      <div className={`flex h-[52px] items-center gap-3 rounded-[14px] pl-2.5 pr-4 ${SURFACE}`}>
        <button
          type="button"
          aria-label={`${playing ? "Pause" : "Play"} ${name}`}
          disabled={media.gone || !!error || !src}
          onClick={() => src && toggleChatAudio(key, src, scroller, terminalId ? { projectName, terminalId } : null)}
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--text-primary)] text-[var(--bg-primary)] outline-none transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-primary)] disabled:opacity-35"
        >
          {playing ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" className="ml-0.5" />}
        </button>
        {problem ? (
          <span className="min-w-0 truncate text-[12.5px] text-[var(--text-muted)]" title={problem}>
            {problem}
          </span>
        ) : (
          <>
            <span className={`${TIME} text-[var(--text-secondary)]`}>{clock(Math.floor(time))}</span>
            <MediaAudioTrack name={name} track={key} time={time} length={length} />
            {length > 0 && <span className={`${TIME} text-[var(--text-muted)]`}>{clock(length)}</span>}
          </>
        )}
      </div>
      <figcaption className="flex min-w-0 text-[12px] text-[var(--text-muted)]">
        {media.gone || failed ? (
          <span className="truncate" title={media.path}>
            {name}
          </span>
        ) : (
          <button
            type="button"
            title={media.path}
            aria-label={`Open ${name}`}
            onClick={() => openFile(media.path)}
            className="truncate rounded-sm outline-none hover:text-[var(--text-primary)] hover:underline focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
          >
            {name}
          </button>
        )}
      </figcaption>
    </figure>
  );
}

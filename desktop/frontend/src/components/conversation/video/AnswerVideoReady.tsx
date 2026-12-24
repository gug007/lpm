import { Ellipsis, Play } from "lucide-react";
import { RevealInFinder } from "../../../../bridge/commands";
import { answerVideoTitle, type AnswerVideo } from "../../../conversation/answerVideo";
import type { ReplyMedia } from "../../../conversation/types";
import { revealLabel } from "../../../machineWords";
import { toast } from "../../../notifications/toast";
import { openAnswerVideo } from "../../../store/answerVideo";
import { useGallerySrc } from "../../gallery/useGallerySrc";
import { clock } from "../../mediaPreview";
import { useConversationScope } from "../conversationScope";
import { useConversationMenu } from "../useConversationMenu";
import { AnswerVideoTile } from "./AnswerVideoTile";

// A finished video under its answer: its still, what it's called and how long
// it is, and Watch.
export function AnswerVideoReady({
  video,
  media,
  onAgain,
}: {
  video: AnswerVideo;
  media: ReplyMedia;
  onAgain: () => void;
}) {
  const { video: actions, resolve } = useConversationScope();
  const { onMore, fromMore, menu } = useConversationMenu({ folds: false });
  const src = useGallerySrc();
  const poster = media.poster ? src(resolve(media.poster)) : null;
  const chapters = media.chapters?.length ?? 0;
  const watch = () => openAnswerVideo(video.id);
  return (
    <>
      <AnswerVideoTile
        title={answerVideoTitle(video)}
        markClassName="bg-[#ebe5d9]"
        mark={
          <button type="button" tabIndex={-1} aria-hidden onClick={watch} className="absolute inset-0 flex items-center justify-center">
            {poster && <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover" />}
            <span className="relative flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[rgba(20,20,20,0.82)] pl-0.5 text-white">
              <Play size={10} fill="currentColor" />
            </span>
          </button>
        }
        actions={
          <span className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={watch}
              className="flex h-7 items-center gap-1.5 rounded-full bg-[var(--accent-violet)] px-3 text-xs font-medium text-white transition-opacity hover:opacity-90"
            >
              <Play size={10} fill="currentColor" aria-hidden />
              Watch
            </button>
            <button
              type="button"
              aria-label="Video options"
              aria-haspopup="menu"
              aria-expanded={fromMore}
              onClick={onMore}
              className={`flex h-6 w-6 items-center justify-center rounded-md hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${fromMore ? "bg-[var(--bg-hover)] text-[var(--text-primary)]" : "text-[var(--text-muted)]"}`}
            >
              <Ellipsis size={13} aria-hidden />
            </button>
          </span>
        }
      >
        <span className="truncate text-[12px] leading-4 text-[var(--text-muted)]">
          {clock(media.duration ?? 0)}
          {chapters > 1 && ` · ${chapters} chapters`}
        </span>
      </AnswerVideoTile>
      {menu([
        {
          label: revealLabel(),
          onClick: () => void RevealInFinder(resolve(media.path)).catch((err: unknown) => toast.error(String(err))),
        },
        { label: "Make it again", onClick: onAgain },
        { label: "Remove", group: true, onClick: () => actions?.remove(video.id) },
      ])}
    </>
  );
}

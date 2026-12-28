import { Ellipsis } from "lucide-react";
import { RevealInFinder } from "../../../../bridge/commands";
import type { AnswerVideo } from "../../../conversation/answerVideo";
import { revealLabel } from "../../../machineWords";
import { toast } from "../../../notifications/toast";
import { isPeerMarked } from "../../../peer/markers";
import { betterThan, VIDEO_QUALITY_INFO } from "../../../videoQuality";
import { useConversationScope } from "../conversationScope";
import { useConversationMenu } from "../useConversationMenu";

// The ⋯ beside a finished video: where its file is, when that's on this
// computer, and making it again, as it is or better.
export function AnswerVideoMenu({ video, path, onAgain }: { video: AnswerVideo; path: string; onAgain: () => void }) {
  const { video: actions } = useConversationScope();
  const { onMore, fromMore, menu } = useConversationMenu({ folds: false });
  const { quality } = video;
  return (
    <>
      <button
        type="button"
        aria-label="Video options"
        aria-haspopup="menu"
        aria-expanded={fromMore}
        onClick={onMore}
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${fromMore ? "bg-[var(--bg-hover)] text-[var(--text-primary)]" : "text-[var(--text-muted)]"}`}
      >
        <Ellipsis size={13} aria-hidden />
      </button>
      {menu([
        ...(isPeerMarked(path)
          ? []
          : [
              {
                label: revealLabel(),
                onClick: () => void RevealInFinder(path).catch((err: unknown) => toast.error(String(err))),
              },
            ]),
        {
          label: "Make it again",
          group: true,
          trailing: quality && quality !== "normal" ? VIDEO_QUALITY_INFO[quality].name : undefined,
          onClick: onAgain,
        },
        ...(quality ? betterThan(quality) : []).map((to) => ({
          label: `Make it in ${VIDEO_QUALITY_INFO[to].name} quality`,
          description: "Keeps the script and the voice",
          onClick: () => actions?.remake(video.id, to),
        })),
        { label: "Remove", group: true, onClick: () => actions?.remove(video.id) },
      ])}
    </>
  );
}

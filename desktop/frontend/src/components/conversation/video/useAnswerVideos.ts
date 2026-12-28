import { useCallback, useEffect, useMemo, useRef } from "react";
import { AnswerVideoRemake, AnswerVideoRemove, AnswerVideoStart } from "../../../../bridge/commands";
import type { AgentSessionRef } from "../../../agentSession";
import type { AnswerVideo, AnswerVideoDepth } from "../../../conversation/answerVideo";
import { NOT_THERE } from "../../../conversation/loadBack";
import type { ConversationFeed } from "../../../conversation/useConversationFeed";
import { toast } from "../../../notifications/toast";
import { peerSlugOf } from "../../../peer/markers";
import { closeAnswerVideo, foundAnswerVideo, useAnswerVideoStore } from "../../../store/answerVideo";
import { openGalleryView } from "../../../store/gallery";
import { ensureVideoReady, HERE } from "../../../store/videoSetup";
import type { VideoQuality } from "../../../videoQuality";
import type { AnswerVideoActions } from "../conversationScope";

export interface AnswerVideos {
  /** Each answer's video, by its entry. */
  byItem: ReadonlyMap<string, AnswerVideo> | undefined;
  /** Why none can be made here. */
  off: string | undefined;
  /** Absent where the computer running the chat is from before these videos. */
  actions: AnswerVideoActions | undefined;
}

// The videos made of a chat's answers: starting one, with the computer running the
// chat, which makes them, set up for it first, and taking one away. One asked for
// from outside the chat is shown once its answer is loaded, however far back it is.
export function useAnswerVideos(
  feed: ConversationFeed,
  projectName: string,
  { provider, sessionId }: AgentSessionRef,
  active: boolean,
  showItem: (id: string) => void,
  resolve: (path: string) => string,
): AnswerVideos {
  const { videos, videosOff: off } = feed.list;
  const { setVideos } = feed;
  const byItem = useMemo(() => videos && new Map(videos.map((video) => [video.item, video])), [videos]);
  const starting = useRef(new Set<string>());

  // One click, one video: a second while the first is on its way does nothing.
  const once = useCallback(
    (key: string, ask: () => Promise<AnswerVideo[]>) => {
      if (starting.current.has(key)) return;
      starting.current.add(key);
      ask()
        .then(setVideos)
        .catch((err: unknown) => toast.error(String(err)))
        .finally(() => starting.current.delete(key));
    },
    [setVideos],
  );
  const start = useCallback(
    (item: string, depth: AnswerVideoDepth, quality?: VideoQuality) => {
      const run = () => once(item, () => AnswerVideoStart(projectName, provider, sessionId, item, depth, quality));
      const then = { run, says: "Your answer's video is on its way." };
      void ensureVideoReady(then, peerSlugOf(projectName) ?? HERE).then((ready) => {
        if (ready) run();
      });
    },
    [projectName, provider, sessionId, once],
  );
  const remake = useCallback(
    (id: string, quality: VideoQuality) =>
      once(id, () => AnswerVideoRemake(projectName, provider, sessionId, id, quality)),
    [projectName, provider, sessionId, once],
  );
  const remove = useCallback(
    (id: string) => {
      AnswerVideoRemove(projectName, provider, sessionId, id)
        .then(setVideos)
        .catch((err: unknown) => toast.error(String(err)));
    },
    [projectName, provider, sessionId, setVideos],
  );
  const offered = videos !== undefined || off !== undefined;
  const actions = useMemo(() => (offered ? { start, remake, remove } : undefined), [offered, start, remake, remove]);

  const wanted = useAnswerVideoStore((s) => (active ? s.find : null));
  const sought = wanted ? videos?.find((v) => v.id === wanted || v.unfinished?.id === wanted) : undefined;
  const { items } = feed.list;
  const { loadingEarlier } = feed;
  const latest = useRef({ feed, resolve });
  latest.current = { feed, resolve };
  useEffect(() => {
    if (!sought) return;
    if (items.some((item) => item.id === sought.item)) {
      foundAnswerVideo();
      showItem(sought.item);
      return;
    }
    if (loadingEarlier) return;
    void latest.current.feed.loadBack(sought.item).then((loaded) => {
      const { find, open } = useAnswerVideoStore.getState();
      if (loaded === "there" || find !== wanted) return;
      foundAnswerVideo();
      if (loaded === "failed") return;
      if (!sought.media) {
        toast.error(NOT_THERE);
        return;
      }
      if (open !== sought.id) return;
      closeAnswerVideo(sought.id);
      openGalleryView(latest.current.resolve(sought.media.path));
    });
  }, [wanted, sought, items, loadingEarlier, showItem]);

  return { byItem, off, actions };
}

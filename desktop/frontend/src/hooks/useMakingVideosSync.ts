import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { tabInUse } from "../agentToasts";
import { chatInUse } from "../chatInUse";
import { tabHomeName } from "../components/ProjectNameDisplay";
import { newlyEnded, type MakingVideo } from "../makingVideos";
import { toast } from "../notifications/toast";
import { openMakingVideo } from "../openMakingVideo";
import { useAnswerVideoStore } from "../store/answerVideo";
import { useAppStore } from "../store/app";
import { peerSlugs, useGalleryStore } from "../store/gallery";
import { useMakingVideosStore } from "../store/makingVideos";
import { toastProject } from "../toastProject";

const CHANGED_EVENT = "videos-making-changed";

function tellFailed(video: MakingVideo): void {
  toast.error("A video didn’t finish", {
    id: `making-video:${video.id}`,
    event: "agentError",
    project: toastProject(video.project),
    description: [video.title, video.error ?? tabHomeName(video.project, useAppStore.getState().projects)].join(" · "),
    action: video.terminalId ? { label: "Open tab", onClick: () => openMakingVideo(video) } : undefined,
  });
}

/** Keeps the videos being made on this computer and every connected one
 *  current, and says when an agent's came to nothing. An answer's video, and
 *  one that's ready, have toasts of their own. */
export function useMakingVideosSync(): void {
  useEffect(() => {
    const load = (machine?: string) => {
      if (!document.hidden) void useMakingVideosStore.getState().load(machine);
    };
    const onVisibility = () => load();
    load();
    const offChanged = EventsOn(CHANGED_EVENT, (from?: { machine: string } | null) => load(from?.machine ?? ""));
    document.addEventListener("visibilitychange", onVisibility);
    // lpm can only watch explaincast's folder once there is one, and a
    // connected computer's word can get lost: each read of the Gallery asks too.
    const offGallery = useGalleryStore.subscribe((s, prev) => {
      if (s.loadedAt !== prev.loadedAt || peerSlugs(s.peers) !== peerSlugs(prev.peers)) load();
    });
    const offVideos = useMakingVideosStore.subscribe((s, prev) => {
      if (s.videos === prev.videos) return;
      const ended = newlyEnded(prev.videos, s.videos);
      const watched = ended.filter((v) => (v.answer ? chatInUse : tabInUse)(v.project, v.terminalId ?? null));
      if (watched.length > 0) s.open(watched.map((v) => v.id));
      ended.filter((v) => v.stage === "failed" && !v.answer && !watched.includes(v)).forEach(tellFailed);
    });
    const offPlayed = useAnswerVideoStore.subscribe((s) => {
      if (s.open) useMakingVideosStore.getState().open([s.open]);
    });
    return () => {
      offChanged();
      document.removeEventListener("visibilitychange", onVisibility);
      offGallery();
      offVideos();
      offPlayed();
    };
  }, []);
}

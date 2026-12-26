import type { MakingVideo } from "./makingVideos";
import { findAnswerVideo, showAnswerVideo } from "./store/answerVideo";
import { useAppStore } from "./store/app";
import { openGalleryView } from "./store/gallery";
import { useMakingVideosStore } from "./store/makingVideos";

/** Goes to where a video is: an answer's to its chat, playing it once it's
 *  ready, and an agent's to the Gallery, or to its tab when it came to nothing
 *  or `to` asks for that. */
export function openMakingVideo(video: MakingVideo, to?: "tab"): void {
  const { stage, answer, terminalId, project, path } = video;
  if (stage !== "making") useMakingVideosStore.getState().open([video.id]);
  if (terminalId && (answer || stage === "failed" || to === "tab")) {
    if (answer && stage === "ready") findAnswerVideo(video.id);
    else if (answer) showAnswerVideo(video.id);
    useAppStore.getState().focusProjectTerminal(project, terminalId);
    return;
  }
  if (stage === "failed") useAppStore.getState().selectProject(project);
  else openGalleryView(path ?? null);
}

import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { chatInUse } from "../chatInUse";
import { toast } from "../notifications/toast";
import { prefixName } from "../peer/markers";
import { findAnswerVideo, showAnswerVideo } from "../store/answerVideo";
import { useAppStore } from "../store/app";
import { toastProject } from "../toastProject";

const DONE_EVENT = "answer-video-done";
const PEER_DONE_EVENT = "peer-answer-video-done";

export interface AnswerVideoNews {
  id: string;
  project: string;
  /** The tab its chat is open in. */
  terminalId?: string | null;
  ready: boolean;
  /** Its title and length, or why it stopped. */
  body: string;
  /** The connected computer it was made on. */
  slug?: string;
}

/** A toast when an answer's video is ready, or didn't finish, in a chat that
 *  isn't on screen: the chat says the same. */
export function useAnswerVideoToasts(): void {
  useEffect(() => {
    const show = (news: AnswerVideoNews) => {
      if (!news?.project) return;
      const local = (name: string) => (news.slug ? prefixName(news.slug, name) : name);
      const project = local(news.project);
      const terminalId = news.terminalId ? local(news.terminalId) : null;
      if (chatInUse(project, terminalId)) return;
      const toTab = () => terminalId && useAppStore.getState().focusProjectTerminal(project, terminalId);
      const options = { id: `answer-video:${news.id}`, description: news.body, project: toastProject(project) };
      if (!news.ready) {
        const see = () => {
          showAnswerVideo(news.id);
          toTab();
        };
        toast.error("The video didn't finish", {
          ...options,
          event: "agentError",
          action: terminalId ? { label: "Open tab", onClick: see } : undefined,
        });
        return;
      }
      const watch = () => {
        findAnswerVideo(news.id);
        toTab();
      };
      toast.success("Your video is ready", {
        ...options,
        event: "agentDone",
        action: terminalId
          ? { label: "Watch", onClick: watch }
          : { label: "Open Gallery", onClick: () => useAppStore.getState().setView("gallery") },
      });
    };
    const offLocal = EventsOn(DONE_EVENT, show);
    const offPeers = EventsOn(PEER_DONE_EVENT, show);
    return () => {
      offLocal();
      offPeers();
    };
  }, []);
}

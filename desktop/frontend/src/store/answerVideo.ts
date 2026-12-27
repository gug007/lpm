import { create } from "zustand";
import { setAgentTabView } from "../conversation/agentTabView";

// The answer's video playing in its chat, one at a time, kept here so one asked
// for from outside its chat plays once its row is drawn.
interface AnswerVideoStore {
  open: string | null;
  /** Asked for from outside its chat, which brings it into view. */
  find: string | null;
}

export const useAnswerVideoStore = create<AnswerVideoStore>(() => ({ open: null, find: null }));

export const openAnswerVideo = (id: string) => useAnswerVideoStore.setState({ open: id });

export const closeAnswerVideo = (id: string) =>
  useAnswerVideoStore.setState((s) => (s.open === id ? { open: null } : s));

/** Plays video `id` in its chat, wherever that is scrolled to. */
export function findAnswerVideo(id: string): void {
  setAgentTabView("conversation");
  useAnswerVideoStore.setState({ open: id, find: id });
}

export const foundAnswerVideo = () => useAnswerVideoStore.setState({ find: null });

/** Brings video `id` into view in its chat as it is, still being made. */
export function showAnswerVideo(id: string): void {
  setAgentTabView("conversation");
  useAnswerVideoStore.setState({ find: id });
}

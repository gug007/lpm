import { create } from "zustand";
import type { AnswerKind } from "../answerKind";
import type { VideoQuality } from "../videoQuality";

// What each terminal's next prompt asks the agent to answer with: a video, an
// image or audio, one at a time. It lives outside the composer because the
// composer is keyed by terminal and remounts on every switch, which would
// otherwise drop the mode from under a half-typed prompt. Session-scoped: the
// mode covers one prompt, so there is nothing to restore.
interface AnswerModeStore {
  modes: Record<string, AnswerKind>;
  // The quality picked for each terminal's next video, gone with that video.
  qualities: Record<string, VideoQuality>;
  // Null goes back to a text answer.
  setMode: (terminalId: string, kind: AnswerKind | null) => void;
  setQuality: (terminalId: string, quality: VideoQuality) => void;
}

export const useAnswerMode = create<AnswerModeStore>((set) => ({
  modes: {},
  qualities: {},
  setMode: (terminalId, kind) =>
    set((s) => {
      if ((s.modes[terminalId] ?? null) === kind) return s;
      const next = { ...s.modes };
      if (kind) next[terminalId] = kind;
      else delete next[terminalId];
      if (kind === "video" || !(terminalId in s.qualities)) return { modes: next };
      const qualities = { ...s.qualities };
      delete qualities[terminalId];
      return { modes: next, qualities };
    }),
  setQuality: (terminalId, quality) => set((s) => ({ qualities: { ...s.qualities, [terminalId]: quality } })),
}));

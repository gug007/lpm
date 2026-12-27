import { create } from "zustand";

// The step the question card on a terminal asks to approve, for its row to say
// it waits rather than runs, and when each was let go on, as the transcript only
// has when it was called.
interface AskedStepStore {
  asked: Record<string, string>;
  answeredAt: Record<string, number>;
}

const KEPT = 20;

export const useAskedStep = create<AskedStepStore>(() => ({ asked: {}, answeredAt: {} }));

/** The card on `terminalId` asks about `step` now; undefined once it's answered. */
export function noteAskedStep(terminalId: string, step: string | undefined, now = Date.now()): void {
  useAskedStep.setState((s) => {
    const before = s.asked[terminalId];
    if (before === step) return s;
    const asked = { ...s.asked };
    if (step) asked[terminalId] = step;
    else delete asked[terminalId];
    const answered = Object.entries(s.answeredAt).filter(([id]) => id !== step && id !== before);
    if (before) answered.push([before, now]);
    return { asked, answeredAt: Object.fromEntries(answered.slice(-KEPT)) };
  });
}

/** The card is no longer drawn: nothing tells when its question is answered. */
export function forgetAskedStep(terminalId: string): void {
  useAskedStep.setState((s) => {
    if (!s.asked[terminalId]) return s;
    const { [terminalId]: _gone, ...asked } = s.asked;
    return { ...s, asked };
  });
}

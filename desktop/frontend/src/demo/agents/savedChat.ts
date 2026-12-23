import type { ConversationItem } from "../../conversation/types";
import type { SeedSession } from "../seed/types";
import { demoConversation, recordPrompt, recordStep } from "./transcript";

/** The chat of a sample tab nobody has opened yet, as its file would hold it. */
export function savedChat(sessionId: string, seed: SeedSession): ConversationItem[] {
  const key = `${sessionId}-saved`;
  if (demoConversation(key).length === 0) {
    const askedAt = Date.now() - seed.ageMs;
    const steps = seed.state === "running" ? seed.task.steps.slice(0, seed.shown) : seed.task.steps;
    recordPrompt(key, seed.task.prompt, askedAt);
    steps.forEach((step, i) => recordStep(key, step, askedAt + Math.round((seed.ageMs * (i + 1)) / steps.length)));
  }
  return demoConversation(key);
}

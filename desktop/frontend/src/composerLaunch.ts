import type { ReactNode } from "react";

// The terminal input standing in for an agent that isn't started yet (the
// launchpad's): what's typed is the agent's first prompt, and Send starts it,
// with nothing typed too.
export interface ComposerLaunch {
  // Where it goes, picked above the field.
  header: ReactNode;
  placeholder: string;
  // Send's face: "Start Claude".
  label: string;
  // Why it can't start, above the toolbar, which turns Send off.
  blocked?: ReactNode;
  // In the model's seat beside Send: what the agent opens with.
  controls: ReactNode;
  // False when it can't start yet, which keeps the prompt in the field.
  start: (text: string, images: Record<string, string>) => boolean;
}

// The launchpad's input in `project`: one per project, its draft kept the way
// a tab's is.
export const launchpadInputId = (project: string) => `launchpad:${project}`;
export const launchpadHistoryKey = (project: string) => `launchpad-prompts:${project}`;

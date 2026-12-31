import { useAppStore } from "../store/app";
import type { DictationHint } from "../store/dictation";
import { talkProjects } from "../talk/plan";

// The names a take into `field` is likely to hear, when it's a project's: a
// prompt or a note, whose box says which one (`data-dictation-project`).
export function dictationNames(field: HTMLElement | null | undefined): DictationHint | undefined {
  const here = field?.closest<HTMLElement>("[data-dictation-project]")?.dataset.dictationProject;
  if (!here) return undefined;
  return { projects: talkProjects(useAppStore.getState().projects, {}), here };
}

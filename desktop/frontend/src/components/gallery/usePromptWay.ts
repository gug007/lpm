import { useMemo, useState } from "react";
import { saveFixPick } from "../../ciFix";
import type { GalleryItem } from "../../gallery/galleryModel";
import { useTerminalTargets } from "../../store/terminalTargets";
import { pickDestinations, type PickDestination } from "../browser/pickTarget";
import { usePickStarts } from "../browser/usePickStarts";
import { promptBlock, promptHint, putInPrompt } from "./promptWay";

export interface PromptWay {
  label: string;
  /** What the button does, or why it can't yet. */
  hint: string;
  ready: boolean;
  /** The agent it starts; null while a tab is open to take the files. */
  start: PickDestination | null;
  /** The agents it can start instead. */
  starts: PickDestination[];
  choose: (id: string) => void;
  /** True once the files are on their way. */
  use: () => boolean;
}

const NONE: PickDestination[] = [];

/** Use in prompt for Gallery files: into the project's open tab, or with none
 *  open into a new one of the agent last started from here or a pick. */
export function usePromptWay(
  items: readonly GalleryItem[],
  project: string | null,
  projectName: (project: string) => string,
): PromptWay {
  const open = useTerminalTargets((s) => !!project && (s.byProject[project]?.length ?? 0) > 0);
  const block = promptBlock(items, project, projectName);
  const options = usePickStarts(project ?? "", !block && !open);
  const [chosen, setChosen] = useState<string | null>(null);
  const { target, choices } = useMemo(() => pickDestinations([], undefined, chosen, options), [options, chosen]);
  const start = open || block ? null : target;
  return {
    label: start ? `Use in ${start.to}` : "Use in prompt",
    hint: block ?? promptHint(items, projectName(project ?? ""), open, start),
    ready: !block && (open || start !== null),
    start,
    starts: start ? choices : NONE,
    choose: (id) => {
      setChosen(id);
      const option = choices.find((c) => c.id === id)?.start;
      if (option) saveFixPick(option);
    },
    use: () => !!project && !block && putInPrompt(items, project, start),
  };
}

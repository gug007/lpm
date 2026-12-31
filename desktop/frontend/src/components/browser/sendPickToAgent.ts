import { savePicture } from "../../savePicture";
import { addToAgentInput } from "./addToAgentInput";
import { openAgentTab } from "./pickStarts";
import type { PickDestination } from "./pickTarget";
import { pickPromptText, type BrowserPick } from "./pickPrompt";

export interface SentPicks {
  /** How many went without their picture, as it couldn't be saved. */
  unpictured: number;
}

/** The picks into the input of the agent they were for, each on lines of its own
 *  with its picture as a chip. An agent that isn't open yet is started first.
 *  Null when no tab opened to take them. */
export async function sendPicksToAgent(
  projectName: string,
  picks: BrowserPick[],
  to: PickDestination,
): Promise<SentPicks | null> {
  const target = to.tab ?? (to.start && (await openAgentTab(projectName, to.start)));
  if (!target) return null;
  const paths = await Promise.all(
    picks.map(({ image }) => (image ? savePicture(target.id, image, "image/png") : null)),
  );
  const images: Record<string, string> = {};
  const pictured = new Set<number>();
  paths.forEach((path, i) => {
    if (!path) return;
    images[i + 1] = path;
    pictured.add(i + 1);
  });
  addToAgentInput(projectName, target, pickPromptText(picks, pictured), images);
  return { unpictured: picks.length - pictured.size };
}

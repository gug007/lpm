import { basename } from "../../path";
import type { GalleryItem } from "../../gallery/galleryModel";
import { toast } from "../../notifications/toast";
import { peerSlugOf, stripMarker } from "../../peer/markers";
import { openAgentTab } from "../browser/pickStarts";
import type { PickDestination } from "../browser/pickTarget";
import { mentionAllInAgent, mentionTarget } from "../files/mentionInAgent";

const named = (items: readonly GalleryItem[]) =>
  items.length === 1 ? `@${basename(items[0].path)}` : `all ${items.length} files`;

/** Why Use in prompt can't take these files; null when nothing is in the way.
 *  An agent reads only its own computer's, which a picker of several checks. */
export function promptBlock(
  items: readonly GalleryItem[],
  project: string | null,
  projectName: (project: string) => string,
): string | null {
  if (!project) return `Open a project to mention ${items.length === 1 ? "this file" : "these files"} to its agent.`;
  if (items.length > 1 && items.some((item) => peerSlugOf(item.path) !== peerSlugOf(project))) {
    return `Some of these files are on another computer than ${projectName(project)}.`;
  }
  return null;
}

/** What Use in prompt does in `project`, or why it can't yet: an open tab gets
 *  the files, and with none the agent `start` is opened for them. */
export function promptHint(
  items: readonly GalleryItem[],
  where: string,
  open: boolean,
  start: PickDestination | null,
): string {
  if (open) {
    return `Adds ${items.length === 1 ? named(items) : `all ${items.length}`} to the agent’s message box in ${where}.`;
  }
  if (start) return `Starts ${start.label} in ${where} with ${named(items)} in its message box.`;
  return `Open a terminal in ${where} to mention ${items.length === 1 ? "this file" : "these files"}.`;
}

/** "@path" for each file into the message box of the project's agent, which
 *  comes on screen in place of the Gallery. With no tab open `start` is opened
 *  first. The paths are the ones the agent knows, a paired computer's own.
 *  False when there's nobody to hand them to. */
export function putInPrompt(items: readonly GalleryItem[], project: string, start: PickDestination | null): boolean {
  const paths = items.map((item) => stripMarker(item.path));
  const target = mentionTarget(project);
  if (target) {
    mentionAllInAgent(project, target, paths, true);
    return true;
  }
  if (!start?.start) return false;
  void openAgentTab(project, start.start).then((tab) => {
    if (tab) mentionAllInAgent(project, tab, paths, true);
    else toast.error(`No agent opened, so ${named(items)} didn't go into a message box`);
  });
  return true;
}

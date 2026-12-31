import type { GalleryItem } from "../../gallery/galleryModel";
import { toast } from "../../notifications/toast";
import { basename } from "../../path";
import { peerSlugOf, stripMarker } from "../../peer/markers";
import { copyImage } from "../conversation/media/copyImage";
import { mentionAllInAgent, mentionInAgent, mentionTarget } from "../files/mentionInAgent";

export const copyPicture = (src: string): Promise<void> =>
  copyImage(src)
    .then(() => void toast.success("Image copied"))
    .catch((err: unknown) => void toast.error("Couldn't copy the image", { description: String(err) }));

// "@path" into the message box of the project's agent, which comes on screen
// in place of the Gallery. The path is the one the agent knows, a paired
// computer's own.
export function mentionInPrompt(item: GalleryItem, project: string): boolean {
  const target = mentionTarget(project);
  if (!target) return false;
  mentionInAgent(project, target, stripMarker(item.path), true);
  return true;
}

// What Use in prompt does, or why it can't yet.
export function mentionHint(
  item: GalleryItem,
  project: string | null,
  canMention: boolean,
  projectName: (project: string) => string,
): string {
  if (!project) return "Open a project to mention this file to its agent.";
  return canMention
    ? `Adds @${basename(item.path)} to the agent’s message box in ${projectName(project)}.`
    : `Open a terminal in ${projectName(project)} to mention this file.`;
}

/** The project whose agent gets several files: the one they were all made in, else `fallback`. */
export function projectForPicks(items: readonly GalleryItem[], fallback: string | null): string | null {
  const [first] = items;
  return first?.project && items.every((item) => item.project === first.project) ? first.project : fallback;
}

export function mentionPicksInPrompt(items: readonly GalleryItem[], project: string): boolean {
  const target = mentionTarget(project);
  if (!target) return false;
  mentionAllInAgent(project, target, items.map((item) => stripMarker(item.path)), true);
  return true;
}

// What Use in prompt does with several files, or why it can't yet: an agent
// reads only its own computer's.
export function mentionPicksHint(
  items: readonly GalleryItem[],
  project: string | null,
  projectName: (project: string) => string,
): { ready: boolean; hint: string } {
  if (!project) return { ready: false, hint: "Open a project to mention these files to its agent." };
  if (items.some((item) => peerSlugOf(item.path) !== peerSlugOf(project))) {
    return { ready: false, hint: `Some of these files are on another computer than ${projectName(project)}.` };
  }
  return mentionTarget(project)
    ? { ready: true, hint: `Adds ${items.length === 1 ? "it" : `all ${items.length}`} to the agent’s message box in ${projectName(project)}.` }
    : { ready: false, hint: `Open a terminal in ${projectName(project)} to mention these files.` };
}

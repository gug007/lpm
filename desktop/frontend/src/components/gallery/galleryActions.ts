import type { GalleryItem } from "../../gallery/galleryModel";
import { basename } from "../../path";
import { stripMarker } from "../../peer/markers";
import { mentionInAgent, mentionTarget } from "../files/mentionInAgent";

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

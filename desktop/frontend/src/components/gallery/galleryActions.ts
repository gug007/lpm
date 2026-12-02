import { GalleryTrash } from "../../../bridge/commands";
import type { GalleryItem } from "../../gallery/galleryModel";
import { toast } from "../../notifications/toast";
import { stripMarker } from "../../peer/markers";
import { trashName } from "../../platform";
import { useAppStore } from "../../store/app";
import { useComposerStore } from "../../store/composer";
import { insertComposerText } from "../../store/composerDrafts";
import { useGalleryStore } from "../../store/gallery";
import { mentionTarget } from "../files/mentionInAgent";

// "@path" into the message box of the project's agent, which comes on screen.
// The path is the one the agent knows, a paired computer's own.
export function mentionInPrompt(item: GalleryItem, project: string): boolean {
  const target = mentionTarget(project);
  if (!target) return false;
  useGalleryStore.getState().view(null);
  insertComposerText(target.id, target.historyKey, `@${stripMarker(item.path)} `);
  useComposerStore.getState().setOpen(true);
  useAppStore.getState().focusProjectTerminal(project, target.id);
  return true;
}

export async function trashGalleryItem(item: GalleryItem): Promise<boolean> {
  try {
    await GalleryTrash(item.path);
  } catch (err) {
    toast.error(`Couldn't move it to the ${trashName()}`, { description: String(err) });
    return false;
  }
  toast.success(`Moved to the ${trashName()}`);
  void useGalleryStore.getState().load();
  return true;
}

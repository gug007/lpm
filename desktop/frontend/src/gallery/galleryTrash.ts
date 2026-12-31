import { GalleryTrash } from "../../bridge/commands";
import { showUndoCloseToast } from "../components/UndoCloseToast";
import { toast } from "../notifications/toast";
import { UNDO_CLOSE_DURATION_MS } from "../pendingClose";
import { trashName } from "../platform";
import { useGalleryStore } from "../store/gallery";
import { itemLabel, type GalleryItem } from "./galleryModel";

const TOAST_ID = "gallery-trash";

// What the toast on screen covers; one Undo takes back all of it.
let batch: GalleryItem[] = [];

const title = () =>
  batch.length === 1
    ? `Moved “${itemLabel(batch[0])}” to the ${trashName()}`
    : `Moved ${batch.length} files to the ${trashName()}`;

/** Takes a file out of the Gallery behind an Undo: hidden now, moved to the
 *  Trash once the toast runs out. Trashing more while it shows adds to it. */
export function trashGalleryItem(item: GalleryItem): void {
  trashGalleryItems([item]);
}

export function trashGalleryItems(items: readonly GalleryItem[]): void {
  const fresh = items.filter((item) => !batch.some((held) => held.path === item.path));
  if (fresh.length === 0) return;
  batch.push(...fresh);
  useGalleryStore.getState().setTrashing(
    fresh.map((item) => item.path),
    true,
  );
  showUndoCloseToast({
    toastId: TOAST_ID,
    title: title(),
    durationMs: UNDO_CLOSE_DURATION_MS,
    endsHidden: true,
    onUndo: undoTrash,
    onFinalize: () => void commitTrash(),
  });
}

function undoTrash(): void {
  const paths = batch.map((item) => item.path);
  batch = [];
  useGalleryStore.getState().setTrashing(paths, false);
  toast.dismiss(TOAST_ID);
}

async function commitTrash(): Promise<void> {
  const items = batch;
  batch = [];
  if (items.length === 0) return;
  const failed: unknown[] = [];
  await Promise.all(items.map((item) => GalleryTrash(item.path).catch((err: unknown) => failed.push(err))));
  if (failed.length > 0) {
    toast.error(`Couldn't move ${failed.length === 1 ? "it" : `${failed.length} files`} to the ${trashName()}`, {
      description: String(failed[0]),
    });
  }
  // Read without them first, so a file that did move never shows again.
  await useGalleryStore.getState().load();
  useGalleryStore.getState().setTrashing(
    items.map((item) => item.path),
    false,
  );
}

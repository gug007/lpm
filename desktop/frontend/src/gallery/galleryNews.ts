import { tabHomeName } from "../components/ProjectNameDisplay";
import { toast } from "../notifications/toast";
import { useAppStore } from "../store/app";
import { openGalleryView } from "../store/gallery";
import { itemLabel, type GalleryItem } from "./galleryModel";

const TOAST_ID = "gallery-fresh";
// What arrives this soon after the last toast joins it instead of adding one.
const TOGETHER_MS = 60_000;

let last: { at: number; items: GalleryItem[] } | null = null;

function titleOf(items: GalleryItem[]): string {
  const [first] = items;
  if (items.length === 1) return first.kind === "video" ? "Video ready" : "Image saved";
  if (items.every((i) => i.kind === "video")) return `${items.length} videos are ready`;
  return `${items.length} new in the Gallery`;
}

// A toast for what an agent just made, newest first, with the way to it.
export function announceFresh(fresh: GalleryItem[], now = Date.now()): void {
  if (fresh.length === 0) return;
  const items = last && now - last.at < TOGETHER_MS ? [...fresh, ...last.items] : fresh;
  last = { at: now, items };
  const [newest] = items;
  const where = newest.project ? ` · ${tabHomeName(newest.project, useAppStore.getState().projects)}` : "";
  toast(titleOf(items), {
    id: TOAST_ID,
    description: `${itemLabel(newest)}${where}`,
    action: { label: "Open in Gallery", onClick: () => openGalleryView(items.length === 1 ? newest.path : null) },
  });
}

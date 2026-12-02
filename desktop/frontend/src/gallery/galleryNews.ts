import { tabHomeName } from "../components/ProjectNameDisplay";
import { toast } from "../notifications/toast";
import { useAppStore } from "../store/app";
import { openGalleryView } from "../store/gallery";
import { itemLabel, type GalleryItem } from "./galleryModel";

// A toast for what an agent just made, newest first, with the way to it.
export function announceFresh(fresh: GalleryItem[]): void {
  const [newest] = fresh;
  if (!newest) return;
  const one = fresh.length === 1;
  const title = !one ? `${fresh.length} new in the Gallery` : newest.kind === "video" ? "Video ready" : "Image saved";
  const where = newest.project ? ` · ${tabHomeName(newest.project, useAppStore.getState().projects)}` : "";
  toast(title, {
    description: `${itemLabel(newest)}${where}`,
    action: { label: "Open in Gallery", onClick: () => openGalleryView(one ? newest.path : null) },
  });
}

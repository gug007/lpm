import type { GalleryItem } from "../../gallery/galleryModel";
import { toast } from "../../notifications/toast";
import { copyImage } from "../conversation/media/copyImage";

export const copyPicture = (src: string): Promise<void> =>
  copyImage(src)
    .then(() => void toast.success("Image copied"))
    .catch((err: unknown) => void toast.error("Couldn't copy the image", { description: String(err) }));

/** The project whose agent gets several files: the one they were all made in, else `fallback`. */
export function projectForPicks(items: readonly GalleryItem[], fallback: string | null): string | null {
  const [first] = items;
  return first?.project && items.every((item) => item.project === first.project) ? first.project : fallback;
}

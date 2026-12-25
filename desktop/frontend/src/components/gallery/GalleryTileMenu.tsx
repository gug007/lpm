import { createPortal } from "react-dom";
import { AtSign, Copy, FolderOpen, Image, Link, Trash2 } from "lucide-react";
import { trashHint, type GalleryItem } from "../../gallery/galleryModel";
import { trashGalleryItem } from "../../gallery/galleryTrash";
import { revealLabel } from "../../machineWords";
import { toast } from "../../notifications/toast";
import { trashName } from "../../platform";
import { copyImage } from "../conversation/media/copyImage";
import { copyAbsolutePath, copyText, revealInFinder } from "../files/fileActions";
import { mentionTarget } from "../files/mentionInAgent";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { mentionHint, mentionInPrompt } from "./galleryActions";

interface GalleryTileMenuProps {
  x: number;
  y: number;
  item: GalleryItem;
  // The picture as it loads from here; null for a video.
  image: string | null;
  // Whose agent Use in prompt writes to.
  project: string | null;
  projectName: (project: string) => string;
  onClose: () => void;
}

/** A Gallery file's right-click menu: the viewer's own actions, without opening it. */
export function GalleryTileMenu({ x, y, item, image, project, projectName, onClose }: GalleryTileMenuProps) {
  const close = (fn: () => void) => () => {
    fn();
    onClose();
  };
  const canMention = project !== null && mentionTarget(project) !== null;
  const copyPicture = (src: string) =>
    void copyImage(src)
      .then(() => toast.success("Image copied"))
      .catch((err: unknown) => toast.error("Couldn't copy the image", { description: String(err) }));
  return createPortal(
    <ContextMenuShell x={x} y={y} minWidth={190} onClose={onClose}>
      <ContextMenuItem
        label="Use in prompt"
        icon={<AtSign size={12} />}
        disabled={!canMention}
        title={mentionHint(item, project, canMention, projectName)}
        onClick={close(() => project && mentionInPrompt(item, project))}
      />
      <ContextMenuSeparator />
      {image && <ContextMenuItem label="Copy image" icon={<Image size={12} />} onClick={close(() => copyPicture(image))} />}
      {item.prompt && (
        <ContextMenuItem
          label="Copy prompt"
          icon={<Copy size={12} />}
          onClick={close(() => void copyText(item.prompt, "Prompt copied"))}
        />
      )}
      <ContextMenuItem
        label="Copy path"
        icon={<Link size={12} />}
        onClick={close(() => void copyAbsolutePath(item.path))}
      />
      <ContextMenuItem
        label={revealLabel()}
        icon={<FolderOpen size={12} />}
        onClick={close(() => void revealInFinder(item.path))}
      />
      <ContextMenuSeparator />
      <ContextMenuItem
        label={`Move to ${trashName()}`}
        icon={<Trash2 size={12} />}
        destructive
        title={trashHint(item)}
        onClick={close(() => trashGalleryItem(item))}
      />
    </ContextMenuShell>,
    document.body,
  );
}

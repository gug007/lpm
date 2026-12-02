import { Images } from "lucide-react";
import { useGalleryStore } from "../../store/gallery";
import { NAME_BADGE } from "./nameBadge";

interface ProjectGalleryChipProps {
  // The project's name as lpm knows it, and as it reads.
  project: string;
  label: string;
  onOpen: () => void;
}

// Beside the project's name once its agents have made something: how many
// images and videos, and the way to its Gallery.
export function ProjectGalleryChip({ project, label, onOpen }: ProjectGalleryChipProps) {
  const made = useGalleryStore((s) => s.items.filter((item) => item.project === project).length);
  if (made === 0) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      title={`Images and videos made in ${label}`}
      aria-label={`Gallery, ${made} made in ${label}`}
      className={`${NAME_BADGE} tabular-nums transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]`}
    >
      <Images size={11} />
      {made}
    </button>
  );
}

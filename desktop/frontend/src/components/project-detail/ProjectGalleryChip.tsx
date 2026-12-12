import { Images } from "lucide-react";
import { useGalleryStore } from "../../store/gallery";
import { NAME_BADGE } from "./nameBadge";

interface ProjectGalleryChipProps {
  // The project's name as lpm knows it, and as it reads.
  project: string;
  label: string;
  // The project's Gallery is on screen: a second click goes back.
  open: boolean;
  onToggle: () => void;
}

// Beside the project's name once its agents have made something: how many
// images and videos, and the way to its Gallery and back.
export function ProjectGalleryChip({ project, label, open, onToggle }: ProjectGalleryChipProps) {
  const made = useGalleryStore((s) => s.items.filter((item) => item.project === project).length);
  if (made === 0) return null;
  return (
    <button
      type="button"
      onClick={onToggle}
      title={open ? `Back to ${label}` : `Images and videos made in ${label}`}
      aria-label={`Gallery, ${made} made in ${label}`}
      aria-pressed={open}
      className={`${open ? NAME_BADGE.replace("text-[var(--text-muted)]", "text-[var(--text-primary)]") : NAME_BADGE} tabular-nums transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]`}
    >
      <Images size={11} />
      {made}
    </button>
  );
}

import { Images } from "lucide-react";
import { useGalleryStore } from "../../store/gallery";

interface ProjectGalleryChipProps {
  // The project's name as lpm knows it, and as it reads.
  project: string;
  label: string;
  onOpen: () => void;
}

// Beside the project's name once its agents have made something: how many
// images and videos, and the way to its Gallery.
export function ProjectGalleryChip({ project, label, onOpen }: ProjectGalleryChipProps) {
  const made = useGalleryStore((s) => {
    let n = 0;
    for (const list of Object.values(s.byMachine)) for (const item of list) if (item.project === project) n++;
    return n;
  });
  if (made === 0) return null;
  return (
    <button
      type="button"
      onClick={() => {
        useGalleryStore.getState().view(null);
        onOpen();
      }}
      title={`Images and videos made in ${label}`}
      aria-label={`Gallery, ${made} made in ${label}`}
      className="ml-2 inline-flex -translate-y-0.5 items-center gap-1 rounded-md bg-[var(--bg-active)] px-1.5 py-0.5 align-middle text-[11px] font-medium tabular-nums tracking-normal text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
    >
      <Images size={11} />
      {made}
    </button>
  );
}

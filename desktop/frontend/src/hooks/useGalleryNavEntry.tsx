import { Images } from "lucide-react";
import type { SidebarNavEntry } from "../components/SidebarNavRow";
import { CountBadge } from "../components/ui/CountBadge";
import { useAppStore } from "../store/app";
import { openGalleryView, useNewGalleryCount } from "../store/gallery";
import { useMakingCount } from "../store/makingVideos";

// The footer's Gallery row: what agents made since it was last open rides on it,
// and the videos they are making now.
export function useGalleryNavEntry(): SidebarNavEntry {
  const active = useAppStore((s) => s.view === "gallery");
  const fresh = useNewGalleryCount();
  const making = useMakingCount();
  const badge = fresh > 0 && <CountBadge count={fresh} label="new in the Gallery" />;
  const beingMade = making > 0 && (
    <span className="flex items-center gap-1.5 text-[11px] tabular-nums text-[var(--text-muted)]">
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[var(--accent-violet)]" />
      {making} being made
    </span>
  );
  return {
    id: "gallery",
    label: "Gallery",
    icon: <Images size={14} strokeWidth={2} />,
    active,
    onSelect: () => openGalleryView(),
    description: "The images and videos your agents made, in every project.",
    trailing: beingMade || badge ? (
      <>
        {beingMade}
        {badge}
      </>
    ) : undefined,
    menuSignal: fresh > 0 ? "new" : undefined,
    menuHints: [
      ...(fresh > 0 ? [`${fresh} new in the Gallery`] : []),
      ...(making > 0 ? [`${making} ${making === 1 ? "video" : "videos"} being made`] : []),
    ],
  };
}

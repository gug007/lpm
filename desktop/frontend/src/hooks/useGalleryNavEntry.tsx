import { Images } from "lucide-react";
import type { SidebarNavEntry } from "../components/SidebarNavRow";
import { CountBadge } from "../components/ui/CountBadge";
import { useAppStore } from "../store/app";
import { openGalleryView, useNewGalleryCount } from "../store/gallery";

// The footer's Gallery row: what agents made since it was last open rides on it.
export function useGalleryNavEntry(): SidebarNavEntry {
  const active = useAppStore((s) => s.view === "gallery");
  const fresh = useNewGalleryCount();
  const badge = <CountBadge count={fresh} label="new in the Gallery" />;
  return {
    id: "gallery",
    label: "Gallery",
    icon: <Images size={14} strokeWidth={2} />,
    active,
    onSelect: () => openGalleryView(),
    description: "The images and videos your agents made, in every project.",
    trailing: fresh > 0 ? badge : undefined,
    menuBadge: fresh > 0 ? badge : undefined,
    menuHints: fresh > 0 ? [`${fresh} new in the Gallery`] : [],
  };
}

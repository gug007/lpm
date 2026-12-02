import { Images } from "lucide-react";
import { GlobalPageHeader } from "../GlobalPageHeader";
import { PageHeader, type PageBack } from "../ui/PageHeader";
import { SegmentedControl } from "../ui/SegmentedControl";

export type GalleryScope = "project" | "all";

interface GalleryHeaderProps {
  // The app-wide page, whose title sits in the window's title-bar row.
  global: boolean;
  scope: GalleryScope;
  // The project the first scope names; null when none can be.
  current: { name: string; label: string } | null;
  back: PageBack | null;
  onScope: (scope: GalleryScope) => void;
  summary: string;
}

export function GalleryHeader({ global, scope, current, back, onScope, summary }: GalleryHeaderProps) {
  const props = {
    title: "Gallery",
    icon: scope === "all" ? Images : undefined,
    back: scope === "project" && back ? back : undefined,
    description: summary,
    actions: current && (
      <SegmentedControl
        ariaLabel="Show media from"
        value={scope}
        onChange={onScope}
        options={[
          { value: "project", label: <span className="block max-w-[180px] truncate">{current.label}</span> },
          { value: "all", label: "All projects" },
        ]}
      />
    ),
  };
  return global ? <GlobalPageHeader {...props} /> : <PageHeader {...props} className="mb-0" />;
}

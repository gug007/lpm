import { Images } from "lucide-react";
import { GlobalPageHeader } from "../GlobalPageHeader";
import { PageHeader, type PageBack } from "../ui/PageHeader";
import { SegmentedControl } from "../ui/SegmentedControl";

export type GalleryScope = "project" | "all";

interface GalleryHeaderProps {
  // The app-wide page, whose title sits in the window's title-bar row.
  global: boolean;
  scope: GalleryScope;
  // The name of the project the first scope shows; null when there is none.
  currentLabel: string | null;
  // The way back to the project in scope.
  back: PageBack | undefined;
  onScope: (scope: GalleryScope) => void;
  summary: string;
}

export function GalleryHeader({ global, scope, currentLabel, back, onScope, summary }: GalleryHeaderProps) {
  const props = {
    title: "Gallery",
    icon: scope === "all" ? Images : undefined,
    back,
    description: summary,
    actions: currentLabel && (
      <SegmentedControl
        ariaLabel="Show media from"
        value={scope}
        onChange={onScope}
        options={[
          { value: "project", label: <span className="block max-w-[180px] truncate">{currentLabel}</span> },
          { value: "all", label: "All projects" },
        ]}
      />
    ),
  };
  return global ? <GlobalPageHeader {...props} wide /> : <PageHeader {...props} className="mb-0" />;
}

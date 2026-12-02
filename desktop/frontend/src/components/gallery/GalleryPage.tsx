import { useCallback, useMemo, useState } from "react";
import { galleryEmpty, gallerySummary } from "../../gallery/galleryCopy";
import {
  gallerySections,
  inProject,
  kindCounts,
  matchesGallery,
  newestFirst,
  ofKind,
  projectCounts,
  type GalleryItem,
  type GalleryKindFilter,
} from "../../gallery/galleryModel";
import { useGalleryOnScreen } from "../../hooks/useGallerySync";
import { useAppStore } from "../../store/app";
import { useGalleryStore } from "../../store/gallery";
import { tabHomeName } from "../ProjectNameDisplay";
import type { PageBack } from "../ui/PageHeader";
import { GalleryEmpty } from "./GalleryEmpty";
import { GalleryGrid } from "./GalleryGrid";
import { GalleryHeader, type GalleryScope } from "./GalleryHeader";
import { GalleryToolbar } from "./GalleryToolbar";
import { GalleryViewer } from "./GalleryViewer";
import { useGallerySrc } from "./useGallerySrc";

const MAX_CHIPS = 8;

interface GalleryPageProps {
  // The project whose Gallery this is; null for the page of every project.
  home: string | null;
  // Back to the project's terminals, on a project's Gallery.
  back?: PageBack;
  shown: boolean;
}

// What agents made, as a grid by day: one project's, or every project's.
export function GalleryPage({ home, back, shown }: GalleryPageProps) {
  useGalleryOnScreen(shown);
  const byMachine = useGalleryStore((s) => s.byMachine);
  const loaded = useGalleryStore((s) => s.loaded);
  const viewing = useGalleryStore((s) => s.viewing);
  const view = useGalleryStore((s) => s.view);
  const projects = useAppStore((s) => s.projects);
  const selected = useAppStore((s) => s.selected);
  const selectProject = useAppStore((s) => s.selectProject);
  const src = useGallerySrc();

  const [scope, setScope] = useState<GalleryScope>(home ? "project" : "all");
  const [picked, setPicked] = useState<string | null>(null);
  const [kind, setKind] = useState<GalleryKindFilter>("all");
  const [query, setQuery] = useState("");

  const projectName = useCallback((name: string) => tabHomeName(name, projects), [projects]);
  const listed = (name: string | null) => (name && projects.some((p) => p.name === name) ? name : null);
  const current = picked ?? home ?? listed(selected);
  const inScope = scope === "project" ? current : null;

  const all = useMemo(() => newestFirst(Object.values(byMachine).flat()), [byMachine]);
  const scoped = useMemo(() => inProject(all, inScope), [all, inScope]);
  const shownItems = useMemo(
    () => ofKind(scoped, kind).filter((item) => matchesGallery(item, query, projectName)),
    [scoped, kind, query, projectName],
  );
  const sections = useMemo(() => gallerySections(shownItems, new Date()), [shownItems]);
  const chips = useMemo(
    () =>
      inScope === null
        ? projectCounts(all)
            .slice(0, MAX_CHIPS)
            .map(({ project, count }) => ({ project, count, label: projectName(project) }))
        : null,
    [inScope, all, projectName],
  );

  // A file opened from elsewhere may be one the filters leave out.
  const stepList: GalleryItem[] = viewing && !shownItems.some((i) => i.path === viewing) ? all : shownItems;
  const closeViewer = useCallback(() => view(null), [view]);
  const pageBack: PageBack | null =
    back && inScope === home ? back : inScope ? { label: projectName(inScope), onClick: () => selectProject(inScope) } : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-3.5">
        <GalleryHeader
          global={home === null}
          scope={inScope ? "project" : "all"}
          current={current ? { name: current, label: projectName(current) } : null}
          back={pageBack}
          onScope={setScope}
          summary={gallerySummary(scoped, inScope)}
        />
        {(scoped.length > 0 || query) && (
          <GalleryToolbar
            kind={kind}
            counts={kindCounts(scoped)}
            onKind={setKind}
            chips={chips}
            onChip={(project) => {
              setPicked(project);
              setScope("project");
            }}
            query={query}
            onQuery={setQuery}
          />
        )}
      </div>
      <div className="-mx-6 mt-[18px] min-h-0 flex-1 overflow-y-auto px-6 pb-10">
        {sections.length > 0 ? (
          <GalleryGrid
            sections={sections}
            src={src}
            projectName={inScope === null ? projectName : null}
            onOpen={(item) => view(item.path)}
          />
        ) : (
          loaded && <GalleryEmpty copy={galleryEmpty(scoped.length, kind, query, inScope && projectName(inScope))} />
        )}
      </div>
      {shown && viewing && (
        <GalleryViewer
          items={stepList}
          path={viewing}
          where={inScope ? projectName(inScope) : "All projects"}
          src={src}
          projectName={projectName}
          fallbackProject={current}
          onPick={view}
          onClose={closeViewer}
          onMentioned={(project) => {
            if (project === home) back?.onClick();
          }}
        />
      )}
    </div>
  );
}

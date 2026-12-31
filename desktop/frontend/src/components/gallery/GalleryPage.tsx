import { useCallback, useEffect, useMemo, useState } from "react";
import { galleryEmpty, gallerySummary } from "../../gallery/galleryCopy";
import {
  gallerySections,
  inProject,
  kindCounts,
  matchesGallery,
  ofKind,
  projectCounts,
  type GalleryItem,
  type GalleryKindFilter,
} from "../../gallery/galleryModel";
import { useGalleryOnScreen } from "../../hooks/useGallerySync";
import { useAppStore } from "../../store/app";
import { useGalleryStore } from "../../store/gallery";
import { useMakingVideos } from "../../store/makingVideos";
import { tabHomeName } from "../ProjectNameDisplay";
import type { PageBack } from "../ui/PageHeader";
import { GalleryEmpty } from "./GalleryEmpty";
import { GalleryGrid } from "./GalleryGrid";
import { GalleryHeader, type GalleryScope } from "./GalleryHeader";
import { GalleryMaking } from "./GalleryMaking";
import { GallerySelectionBar } from "./GallerySelectionBar";
import { GalleryTileMenu } from "./GalleryTileMenu";
import { GalleryToolbar } from "./GalleryToolbar";
import { GalleryViewer } from "./GalleryViewer";
import { useGalleryPicks } from "./useGalleryPicks";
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
  const all = useGalleryStore((s) => s.items);
  const loaded = useGalleryStore((s) => s.loaded);
  const request = useGalleryStore((s) => s.request);
  const projects = useAppStore((s) => s.projects);
  const selected = useAppStore((s) => s.selected);
  const selectProject = useAppStore((s) => s.selectProject);
  const src = useGallerySrc();

  const [scope, setScope] = useState<GalleryScope>(home ? "project" : "all");
  const [picked, setPicked] = useState<string | null>(null);
  const [kind, setKind] = useState<GalleryKindFilter>("all");
  const [query, setQuery] = useState("");
  const [viewing, setViewing] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ item: GalleryItem; x: number; y: number } | null>(null);
  const openMenu = useCallback((item: GalleryItem, at: { x: number; y: number }) => setMenu({ item, ...at }), []);
  const closeViewer = useCallback(() => setViewing(null), []);

  // A file asked for from elsewhere opens in the Gallery of every project.
  useEffect(() => {
    if (!shown || home !== null || request === null) return;
    setViewing(request);
    useGalleryStore.setState({ request: null });
  }, [shown, home, request]);

  const projectName = useCallback((name: string) => tabHomeName(name, projects), [projects]);
  const listed = (name: string | null) => (name && projects.some((p) => p.name === name) ? name : null);
  const current = picked ?? home ?? listed(selected);
  const inScope = scope === "project" ? current : null;

  const scoped = useMemo(() => inProject(all, inScope), [all, inScope]);
  const allMaking = useMakingVideos();
  const making = useMemo(
    () => (kind === "image" || query.trim() ? [] : inProject(allMaking, inScope)),
    [allMaking, inScope, kind, query],
  );
  const counts = useMemo(() => kindCounts(scoped), [scoped]);
  const shownItems = useMemo(
    () => ofKind(scoped, kind).filter((item) => matchesGallery(item, query, projectName)),
    [scoped, kind, query, projectName],
  );
  const sections = useMemo(() => gallerySections(shownItems, new Date()), [shownItems]);
  const picks = useGalleryPicks(shownItems, shown, viewing !== null || menu !== null);
  const used = useMemo(() => (inScope === null ? projectCounts(all) : null), [inScope, all]);
  const chips = useMemo(
    () => used?.slice(0, MAX_CHIPS).map(({ project, count }) => ({ project, count, label: projectName(project) })) ?? null,
    [used, projectName],
  );

  // A file opened from elsewhere may be one the filters leave out.
  const stepList: GalleryItem[] = viewing && !shownItems.some((i) => i.path === viewing) ? all : shownItems;
  const pageBack: PageBack | undefined =
    back && inScope === home ? back : inScope ? { label: projectName(inScope), onClick: () => selectProject(inScope) } : undefined;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-3.5">
        <GalleryHeader
          global={home === null}
          scope={inScope ? "project" : "all"}
          currentLabel={current && projectName(current)}
          back={pageBack}
          onScope={setScope}
          summary={gallerySummary(counts, used && used.length)}
        />
        {(scoped.length > 0 || query) && (
          <GalleryToolbar
            kind={kind}
            counts={counts}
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
      <div className={`-mx-6 mt-[18px] min-h-0 flex-1 overflow-y-auto px-6 ${picks.picked.length > 0 ? "pb-20" : "pb-10"}`}>
        {shown && making.length > 0 && (
          <GalleryMaking videos={making} src={src} projectName={inScope === null ? projectName : null} />
        )}
        {sections.length > 0 ? (
          <GalleryGrid
            sections={sections}
            src={src}
            projectName={inScope === null ? projectName : null}
            ticked={picks.paths}
            onTick={picks.toggle}
            onOpen={setViewing}
            onMenu={openMenu}
          />
        ) : (
          loaded && making.length === 0 && <GalleryEmpty copy={galleryEmpty(scoped.length, kind, query, inScope && projectName(inScope))} />
        )}
      </div>
      {picks.picked.length > 0 && (
        <GallerySelectionBar
          picked={picks.picked}
          fallbackProject={current}
          projectName={projectName}
          onDone={picks.clear}
        />
      )}
      {shown && menu && (
        <GalleryTileMenu
          key={menu.item.path}
          x={menu.x}
          y={menu.y}
          item={menu.item}
          image={menu.item.kind === "image" ? src(menu.item.path) : null}
          project={menu.item.project || current}
          projectName={projectName}
          onClose={() => setMenu(null)}
        />
      )}
      {shown && viewing && (
        <GalleryViewer
          items={stepList}
          path={viewing}
          where={inScope ? projectName(inScope) : "All projects"}
          src={src}
          projectName={projectName}
          fallbackProject={current}
          onPick={setViewing}
          onClose={closeViewer}
        />
      )}
    </div>
  );
}

import { showUndoCloseToast } from "../components/UndoCloseToast";
import { toast } from "../notifications/toast";
import { UNDO_CLOSE_DURATION_MS } from "../pendingClose";
import { useAppStore } from "../store/app";
import { useSettingsStore } from "../store/settings";
import type { ProjectInfo } from "../types";
import {
  layoutOwner,
  withDefaultLayout,
  withLayoutRoot,
  withRestoredLayout,
  withSavedLayout,
  withoutSavedLayout,
  type ProjectLayouts,
  type SavedLayout,
  type SavedLayoutNode,
  type SavedLayoutsConfig,
} from "../savedLayouts";

const NONE: ProjectLayouts = { layouts: [] };

function ownerIn(projects: readonly ProjectInfo[], projectName: string): string {
  const project = projects.find((p) => p.name === projectName);
  return project ? layoutOwner(project) : projectName;
}

const ownerOf = (projectName: string) => ownerIn(useAppStore.getState().projects, projectName);

// Writes start from the settings as they are now, not as last rendered: the
// file is the source of truth and two quick edits must not undo each other.
function edit(fn: (config: SavedLayoutsConfig | undefined) => SavedLayoutsConfig | undefined) {
  const savedLayouts = fn(useSettingsStore.getState().savedLayouts);
  void useSettingsStore.getState().update({ savedLayouts });
}

export function useProjectLayouts(projectName: string): ProjectLayouts {
  const owner = useAppStore((s) => ownerIn(s.projects, projectName));
  return useSettingsStore((s) => s.savedLayouts?.[owner] ?? NONE);
}

export function defaultLayoutFor(projectName: string): SavedLayout | undefined {
  const own = useSettingsStore.getState().savedLayouts?.[ownerOf(projectName)];
  return own?.layouts.find((l) => l.id === own.defaultId);
}

export function saveLayout(projectName: string, name: string, root: SavedLayoutNode) {
  const layout: SavedLayout = { id: `layout-${Date.now().toString(36)}`, name, root };
  edit((config) => withSavedLayout(config, ownerOf(projectName), layout));
}

export function replaceLayout(projectName: string, layout: SavedLayout) {
  edit((config) => withSavedLayout(config, ownerOf(projectName), layout));
}

function offerUndo(layout: SavedLayout, title: string, undo: () => void) {
  const toastId = `layout-${layout.id}`;
  showUndoCloseToast({
    toastId,
    title,
    durationMs: UNDO_CLOSE_DURATION_MS,
    onUndo: () => {
      undo();
      toast.dismiss(toastId);
    },
    onFinalize: () => {},
  });
}

export function replaceLayoutPanes(projectName: string, layout: SavedLayout, root: SavedLayoutNode) {
  const owner = ownerOf(projectName);
  edit((config) => withLayoutRoot(config, owner, layout.id, root));
  offerUndo(layout, `Replaced layout “${layout.name}”`, () =>
    edit((config) => withLayoutRoot(config, owner, layout.id, layout.root)),
  );
}

export function deleteLayout(projectName: string, layout: SavedLayout) {
  const owner = ownerOf(projectName);
  const own = useSettingsStore.getState().savedLayouts?.[owner] ?? NONE;
  const index = own.layouts.findIndex((l) => l.id === layout.id);
  edit((config) => withoutSavedLayout(config, owner, layout.id));
  offerUndo(layout, `Deleted layout “${layout.name}”`, () =>
    edit((config) => withRestoredLayout(config, owner, layout, Math.max(0, index), own.defaultId === layout.id)),
  );
}

export function setDefaultLayout(projectName: string, id: string | undefined) {
  edit((config) => withDefaultLayout(config, ownerOf(projectName), id));
}

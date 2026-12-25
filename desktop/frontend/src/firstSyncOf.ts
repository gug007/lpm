import { isWindowsHostPath, parsePeerMarker, stripMarker } from "./peer/markers";
import type { FollowState } from "./followApi";
import type { SyncSource } from "./components/syncSource";
import { useAppStore } from "./store/app";
import { openFirstSync } from "./store/firstSyncs";

/// What a synced copy is of, as it's named on its machine: by its folder there
/// while that machine isn't connected.
export function sourceOf({ slug, sourceRoot }: FollowState): SyncSource {
  const project = useAppStore.getState().projects.find((p) => {
    const marker = parsePeerMarker(p.root);
    return marker?.kind === "root" && marker.slug === slug && marker.raw === sourceRoot;
  });
  const folder = sourceRoot.split(isWindowsHostPath(sourceRoot) ? /[\\/]/ : "/").filter(Boolean).pop();
  return { slug, sourceRoot, remoteName: project ? stripMarker(project.name) : (folder ?? sourceRoot) };
}

/// The dialog on a copy still being set up.
export function showSetUp(follow: FollowState) {
  void openFirstSync(sourceOf(follow));
}

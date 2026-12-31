// One difference a config sync would settle, as peersync.rs plans it.
export interface SyncItem {
  kind: "project" | "global" | "template" | "skill" | "kept-skill" | "shared-skill";
  // A kept-skill names its project too, as `<project>/<skill>`.
  name: string;
  direction: "toLocal" | "toRemote";
  // When each side last changed it, in ms. 0 on a side that doesn't have it.
  localMtime: number;
  remoteMtime: number;
  // Changed on both Macs since they last matched; one version wins.
  conflict?: boolean;
  // Removes the file on the destination side rather than copying content.
  deleted?: boolean;
}

export const syncItemKey = (item: Pick<SyncItem, "kind" | "name">) => `${item.kind}:${item.name}`;

export function syncItemLabel(item: Pick<SyncItem, "kind" | "name">): string {
  if (item.kind === "skill") return `/${item.name}`;
  if (item.kind !== "kept-skill") return item.name;
  const cut = item.name.lastIndexOf("/");
  return `/${item.name.slice(cut + 1)} in ${item.name.slice(0, cut)}`;
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ListDirFiles } from "../../bridge/commands";
import { findParentProject, projectDisplayName } from "../components/ProjectNameDisplay";
import { keepSame, type MentionItem } from "../mentions";
import type { OtherFiles } from "../mentionSearch";
import { joinPath, toSlash, windowsRules } from "../path";
import { peerSlugOf, stripMarker } from "../peer/markers";
import type { ProjectInfo } from "../types";

export interface OtherProject {
  root: string;
  label: string;
  // What names it in front of the slash: its own name or the one the sidebar
  // shows, with a "-" where a space would end the mention.
  names: string[];
}

const typed = (name: string) => name.trim().replace(/\s+/g, "-").toLowerCase();

// The projects an agent in `own` can open files of: those on its computer.
export function otherProjects(projects: ProjectInfo[], own: ProjectInfo | undefined): OtherProject[] {
  if (!own || own.isRemote) return [];
  const slug = peerSlugOf(own.root);
  return projects
    .filter((p) => p.name !== own.name && !!p.root && !p.isRemote && peerSlugOf(p.root) === slug)
    .map((p) => {
      const label = projectDisplayName(p, findParentProject(p, projects));
      return { root: p.root, label, names: [typed(label), typed(stripMarker(p.name))] };
    });
}

export function fileRows(project: OtherProject, list: { path: string; isDir: boolean }[]): MentionItem[] {
  const win = windowsRules(project.root);
  const root = stripMarker(project.root);
  return list.map((e) => {
    const path = win ? toSlash(e.path, true) : e.path;
    return {
      kind: e.isDir ? "dir" : "file",
      label: path,
      insert: joinPath(root, path, win),
      search: path,
      step: `${typed(project.label)}/${path}`,
      from: project.label,
      root: project.root,
      tag: project.label,
    };
  });
}

// The files of another project, named in front of a slash in an "@" mention.
// Read once its slash is typed, and again each time it is typed anew.
export function useOtherProjectFiles(projects: ProjectInfo[], own: ProjectInfo | undefined, active: boolean) {
  const [read, setRead] = useState<ReadonlyMap<string, MentionItem[]>>(new Map());
  const others = useMemo(() => otherProjects(projects, own), [projects, own]);
  const reading = useRef(new Set<string>());
  const lastTyped = useRef("");

  useEffect(() => {
    if (!active) setRead((prev) => (prev.size > 0 ? new Map() : prev));
  }, [active]);

  const named = useCallback(
    (frag: string) => {
      const cut = frag.indexOf("/");
      if (cut <= 0) return null;
      const name = frag.slice(0, cut).toLowerCase();
      const project = others.find((p) => p.names.includes(name));
      return project ? { project, rest: frag.slice(cut + 1) } : null;
    },
    [others],
  );

  const readFor = useCallback(
    (frag: string) => {
      const same = lastTyped.current === frag;
      lastTyped.current = frag;
      const hit = same ? null : named(frag);
      if (!hit || (hit.rest && read.has(hit.project.root)) || reading.current.has(hit.project.root)) return;
      const { root } = hit.project;
      reading.current.add(root);
      void (ListDirFiles(root) as Promise<{ path: string; isDir: boolean }[]>)
        .then((list) => {
          const rows = fileRows(hit.project, list ?? []);
          setRead((prev) => {
            const kept = keepSame(prev.get(root) ?? [], rows);
            return kept === prev.get(root) ? prev : new Map(prev).set(root, kept);
          });
        })
        .catch(() => {})
        .finally(() => reading.current.delete(root));
    },
    [named, read],
  );

  const find = useCallback(
    (frag: string): OtherFiles | null => {
      const hit = named(frag);
      return hit && { items: read.get(hit.project.root) ?? [], rest: hit.rest };
    },
    [named, read],
  );

  return { find, readFor };
}

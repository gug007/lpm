import { useEffect, useState } from "react";
import { toggleSpared } from "../removalChoice";
import type { ProjectInfo } from "../types";

export interface SparedChoice {
  spared: ReadonlySet<string>;
  toggle: (project: ProjectInfo) => void;
}

const NONE: ReadonlySet<string> = new Set();

// The projects unticked in a dialog that deletes several. Forgotten as it closes.
export function useSpared(projects: readonly ProjectInfo[], open: boolean): SparedChoice {
  const [spared, setSpared] = useState(NONE);
  useEffect(() => setSpared(NONE), [open]);
  return { spared, toggle: (project) => setSpared((prev) => toggleSpared(projects, prev, project)) };
}

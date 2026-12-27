import { useEffect, useState } from "react";
import { QuickTerminalProject } from "../../../bridge/commands";
import { useEventListener } from "../../hooks/useEventListener";

export interface OpenProject {
  label: string;
  root: string;
}

const read = (): Promise<OpenProject | null> => QuickTerminalProject().catch(() => null);

// The project open in lpm, read each time this window is about to be used: it
// drops down, or is clicked after a look at lpm behind it.
export function useOpenProject(shown: boolean): OpenProject | null {
  const [project, setProject] = useState<OpenProject | null>(null);
  useEffect(() => {
    if (shown) void read().then(setProject);
  }, [shown]);
  useEventListener("focus", () => void read().then(setProject), window);
  return project;
}

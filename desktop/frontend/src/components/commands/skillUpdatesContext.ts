import { createContext, useContext } from "react";
import type { SkillSource } from "../../lpmCommands";

// What the Skills tab knows of its global skills' sources, for the rows, the
// skill's own view and the header to read without being handed it.
export interface SkillUpdatesView {
  sourceOf: (name: string) => SkillSource | undefined;
  isUpdating: (name: string) => boolean;
  // The global skills whose source has a newer version.
  behind: string[];
  update: (names: string[]) => void;
  share: (name: string, shared: boolean) => void;
}

const NOTHING: SkillUpdatesView = {
  sourceOf: () => undefined,
  isUpdating: () => false,
  behind: [],
  update: () => {},
  share: () => {},
};

export const SkillUpdatesContext = createContext<SkillUpdatesView>(NOTHING);

export function useSkillUpdatesView(): SkillUpdatesView {
  return useContext(SkillUpdatesContext);
}

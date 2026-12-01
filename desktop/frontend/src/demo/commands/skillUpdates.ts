import type { SkillSource, SkillUpdateResult, SkillUpdates } from "../../lpmCommands";
import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { globalOtherNames } from "./lpmCommands";
import { seedData } from "./state";

// Where the demo's global skills came from, as a Mac would say. Updating one
// takes it to its source's version at once.

let sources: SkillSource[] | null = null;
let checkedAt: number | null = null;

// Only a skill still among the global others has a source, as on a real computer.
function current(): SkillSource[] {
  sources ??= (seedData().lpmCommands?.sources ?? []).map((s) => ({ ...s }));
  const others = new Set(globalOtherNames());
  return sources.filter((s) => others.has(s.name));
}

function updates(): SkillUpdates {
  checkedAt ??= Date.now();
  return { sources: current().map((s) => ({ ...s })), checkedAt };
}

export const skillUpdateCommands: CommandMap = {
  skill_updates: (): SkillUpdates => updates(),
  update_skills: ({ names }): SkillUpdateResult => {
    const asked = Array.isArray(names) ? names.map(String) : [];
    const updated: string[] = [];
    const failed: SkillUpdateResult["failed"] = [];
    for (const name of asked) {
      const source = current().find((s) => s.name === name);
      if (!source) failed.push({ name, error: `/${name} has no source lpm can update it from.` });
      else {
        source.updateAvailable = false;
        updated.push(name);
      }
    }
    if (updated.length > 0) emitEvent("lpm-commands-changed", "");
    return { updated, failed, updates: updates() };
  },
};

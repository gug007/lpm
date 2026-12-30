import type { SkillChanges, SkillSource, SkillUpdateResult, SkillUpdates } from "../../lpmCommands";
import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { globalOthers, otherSkillFile } from "./lpmCommands";
import { seedData } from "./state";

// Where the demo's global skills came from, as a Mac would say. Updating one
// takes it to its source's version at once.

let sources: SkillSource[] | null = null;
let checkedAt: number | null = null;

// Only a skill still among the global others has a source, as on a real computer.
function current(): SkillSource[] {
  sources ??= (seedData().lpmCommands?.sources ?? []).map((s) => ({ ...s }));
  const others = new Set(globalOthers().map((o) => o.name));
  return sources.filter((s) => others.has(s.name));
}

function updates(): SkillUpdates {
  checkedAt ??= Date.now();
  return { sources: current().map((s) => ({ ...s })), checkedAt };
}

const newerOf = (name: string) => seedData().lpmCommands?.newer?.[name];

function changes(name: string): SkillChanges {
  const skill = globalOthers().find((o) => o.name === name);
  const newer = newerOf(name);
  if (!skill || !newer) throw new Error(`/${name} has no source lpm can compare it with.`);
  return {
    installed: otherSkillFile(skill),
    latest: otherSkillFile({ ...skill, preview: newer.preview }),
    others: newer.others,
    url: newer.url,
    problem: null,
  };
}

export const skillUpdateCommands: CommandMap = {
  skill_updates: (): SkillUpdates => updates(),
  skill_changes: ({ name }): SkillChanges => changes(String(name)),
  update_skills: ({ names }): SkillUpdateResult => {
    const asked = Array.isArray(names) ? names.map(String) : [];
    const updated: string[] = [];
    const failed: SkillUpdateResult["failed"] = [];
    for (const name of asked) {
      const source = current().find((s) => s.name === name);
      if (!source) failed.push({ name, error: `/${name} has no source lpm can update it from.` });
      else {
        source.updateAvailable = false;
        const skill = globalOthers().find((o) => o.name === name);
        const newer = newerOf(name);
        if (skill && newer) skill.preview = newer.preview;
        updated.push(name);
      }
    }
    if (updated.length > 0) emitEvent("lpm-commands-changed", "");
    return { updated, failed, updates: updates() };
  },
};

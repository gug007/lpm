import type { CopyScript, CopyScripts } from "../../copyScripts";
import type { CommandMap } from "../backend";
import { project } from "./state";

// The scripts each sample project runs for its copies, kept for the visit.
const saved = new Map<string, { setup: string; cleanup: string }>();

function originalOf(name: unknown): string {
  const p = project(String(name));
  if (!p) throw new Error(`project "${name}" not found`);
  return p.parentName ?? p.name;
}

export const setupScriptOf = (name: string): string => saved.get(originalOf(name))?.setup ?? "";

const script = (command: string): CopyScript => ({ command, repo: "", held: false });

function read({ name }: Record<string, unknown>): CopyScripts {
  const { setup, cleanup } = saved.get(originalOf(name)) ?? { setup: "", cleanup: "" };
  return { setup: script(setup), cleanup: script(cleanup) };
}

function save(args: Record<string, unknown>): CopyScripts {
  saved.set(originalOf(args.name), { setup: String(args.setup).trim(), cleanup: String(args.cleanup).trim() });
  return read(args);
}

export const copyScriptsCommands: CommandMap = {
  copy_scripts: read,
  set_copy_scripts: save,
  allow_copy_scripts: read,
};

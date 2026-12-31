import {
  CreateTemplate,
  DeleteTemplate,
  ListTemplates,
  ReadTemplate,
  RenameTemplate,
  SaveTemplate,
  SetTemplateUse,
  TemplateUse as ReadTemplateUse,
} from "../../../bridge/commands";
import type { TemplateUse } from "../../templateUse";
import type { MachineRun } from "./machineCommands";

// The config templates a machine keeps for its projects to extend (templates.rs).
// Each change emits `templates-changed`, a host's too (forwarded here).
export interface TemplateCommands {
  list: () => Promise<string[]>;
  read: (name: string) => Promise<string>;
  save: (name: string, content: string) => Promise<void>;
  create: (name: string) => Promise<void>;
  // Takes it out of the configs that name it too, or fails and changes nothing.
  remove: (name: string) => Promise<void>;
  rename: (oldName: string, newName: string) => Promise<void>;
  use: (name: string) => Promise<TemplateUse | null>;
  setUse: (name: string, project: string, on: boolean) => Promise<void>;
}

const names = (list: unknown): string[] =>
  Array.isArray(list)
    ? list.map((t: { name?: unknown }) => t?.name).filter((n): n is string => typeof n === "string")
    : [];

const usage = (answer: unknown): TemplateUse | null =>
  Array.isArray((answer as TemplateUse | null)?.projects) ? (answer as TemplateUse) : null;

export const LOCAL_TEMPLATES: TemplateCommands = {
  list: () => ListTemplates().then(names),
  read: (name) => ReadTemplate(name),
  save: (name, content) => SaveTemplate(name, content),
  create: (name) => CreateTemplate(name),
  remove: (name) => DeleteTemplate(name),
  rename: (oldName, newName) => RenameTemplate(oldName, newName),
  use: (name) => ReadTemplateUse(name).then(usage),
  setUse: (name, project, on) => SetTemplateUse(name, project, on),
};

export function peerTemplates(run: MachineRun): TemplateCommands {
  return {
    list: () => run("list_templates").then(names),
    read: (name) => run("read_template", { name }),
    save: (name, content) => run("save_template", { name, content }),
    create: (name) => run("create_template", { name }),
    remove: (name) => run("delete_template", { name }),
    rename: (oldName, newName) => run("rename_template", { oldName, newName }),
    use: (name) => run("template_use", { name }).then(usage),
    setUse: (name, project, on) => run("set_template_use", { name, project, on }),
  };
}

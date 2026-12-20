import type { CommandMap } from "../backend";

// The AI instructions typed in this visit, the machine's under their key and a
// project's under "project/key". The sample repos hold no rules of their own.
const texts = new Map<string, string>();
const globalOff = new Set<unknown>();

const store = (key: string, content: unknown) => {
  texts.set(key, typeof content === "string" ? content : "");
  return null;
};
const read = (key: string) => texts.get(key) ?? "";

export const instructionCommands: CommandMap = {
  read_commit_instructions: () => read("commit"),
  save_commit_instructions: ({ content }) => store("commit", content),
  read_pr_title_instructions: () => read("pr-title"),
  save_pr_title_instructions: ({ content }) => store("pr-title", content),
  read_pr_description_instructions: () => read("pr-description"),
  save_pr_description_instructions: ({ content }) => store("pr-description", content),
  read_branch_name_instructions: () => read("branch-name"),
  save_branch_name_instructions: ({ content }) => store("branch-name", content),
  read_project_instructions: ({ project, key }) => read(`${project}/${key}`),
  save_project_instructions: ({ project, key, content }) => store(`${project}/${key}`, content),
  read_repo_rules: ({ project }) => ({ useGlobal: !globalOff.has(project), files: {} }),
  set_use_global_instructions: ({ project, on }) => {
    if (on) globalOff.delete(project);
    else globalOff.add(project);
    return null;
  },
};

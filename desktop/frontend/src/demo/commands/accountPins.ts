import type { ClaudeAccountChoice, ProjectInfo } from "../../types";
import type { CommandMap } from "../backend";
import { changed } from "./state";

type Pins = Pick<ProjectInfo, "claudeAccount" | "claudeAccounts" | "codexAccount">;

// The accounts each project's new sessions were set to, by project.
const pins = new Map<string, Pins>();

export const accountPins = (project: string): Pins => pins.get(project) ?? {};

function claudePins(choice: ClaudeAccountChoice): Pins {
  if (choice.kind === "pin") return { claudeAccount: choice.id };
  return choice.kind === "list" ? { claudeAccounts: choice.ids } : {};
}

export const accountPinCommands: CommandMap = {
  set_claude_account_choice: ({ name, choice }) => {
    const project = String(name);
    pins.set(project, { codexAccount: accountPins(project).codexAccount, ...claudePins(choice as ClaudeAccountChoice) });
    changed();
    return null;
  },
  set_codex_account: ({ name, account }) => {
    const project = String(name);
    pins.set(project, { ...accountPins(project), codexAccount: account === null ? undefined : String(account) });
    changed();
    return null;
  },
};

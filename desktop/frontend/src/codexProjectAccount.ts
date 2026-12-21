import { MAIN_LOGIN } from "./claudePoolText";
import type { CodexAccount, ProjectInfo } from "./types";

// The Codex account a project's new sessions run as, as codex_choice.rs works
// it out: its own choice, else its parent's, else the main login. An account
// that was removed is the main login too.
export function projectCodexAccount(
  project: ProjectInfo,
  projects: ProjectInfo[],
  accounts: CodexAccount[],
): string | null {
  if (project.isRemote) return null;
  const parent = project.parentName ? projects.find((p) => p.name === project.parentName) : undefined;
  const chosen = project.codexAccount ?? parent?.codexAccount;
  return chosen && accounts.some((a) => a.id === chosen) ? chosen : MAIN_LOGIN;
}

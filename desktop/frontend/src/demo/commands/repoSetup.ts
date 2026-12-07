import type { RepoSetup } from "../../types";
import type { CommandMap } from "../backend";
import type { SeedService } from "../seed/types";
import { PLACEHOLDER } from "../seed/sample/folders";
import { changed, project, type Project } from "./state";

// Another tool's file in a sample folder, offered as the Mac offers it
// (repo_setup.rs): only what the project doesn't run yet.
function missing(p: Project): SeedService[] {
  return (p.toolSetup?.services ?? []).filter((s) => !p.services.some((have) => have.cmd === s.cmd));
}

export const repoSetupCommands: CommandMap = {
  repo_setup_offer: ({ name }): RepoSetup | null => {
    const p = project(String(name));
    const services = p ? missing(p) : [];
    if (!p?.toolSetup || services.length === 0) return null;
    return {
      file: p.toolSetup.file,
      tool: p.toolSetup.tool,
      services: services.map((s) => ({ name: s.name, cmd: s.cmd, cwd: "", port: s.port ?? null, env: {} })),
    };
  },
  add_repo_setup: ({ name }): string[] => {
    const p = project(String(name));
    if (!p) return [];
    const added = missing(p);
    p.services = [...p.services.filter((s) => s.cmd !== PLACEHOLDER.cmd), ...added];
    changed();
    return added.map((s) => s.name);
  },
};

import type { CommandMap } from "../backend";

// Continue in another agent: Demo Mode keeps no memory files, so the session is
// named the way the Mac would name it and the new agent opens with it.
export const handoffCommands: CommandMap = {
  write_handoff_memory: ({ project, title, session }) => {
    const words = String(title || `${String(project)} handover`).toLowerCase().match(/[a-z0-9]+/g) ?? [];
    const name = typeof session === "string" && session ? session : words.slice(0, 5).join("-") || "handover";
    return { name, path: `~/.lpm/memory/${String(project)}/${name}.md` };
  },
};

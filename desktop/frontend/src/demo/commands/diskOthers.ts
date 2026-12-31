import type { OtherLine, OtherPart } from "../../diskApi";
import type { CommandMap } from "../backend";
import { demoListed } from "./archive";
import { GB } from "./diskMemory";
import { project } from "./state";
import { wait } from "../wait";

// What takes the rest of the demo's disk, in GB by what each line is made of.
const OTHERS: Record<string, { name: string; bytes: number; parts?: Record<string, number> }> = {
  projects: {
    name: "Your projects",
    bytes: 61 * GB,
    parts: { "ml-pipeline": 31.8, "mobile-app": 12.4, "saas-app": 8.7, "auth-service": 4.6, "docs-site": 3.5 },
  },
  docker: { name: "Docker", bytes: 38 * GB, parts: { images: 24.1, volumes: 12.6, containers: 1.3 } },
  simulators: { name: "Simulators", bytes: 31.4 * GB },
  runtimes: { name: "iOS versions for simulators", bytes: 24.8 * GB },
  emulators: { name: "Android emulators", bytes: 12.1 * GB },
  machines: { name: "Virtual machines", bytes: 18.5 * GB, parts: { Tart: 11.2, Lima: 7.3 } },
  chats: { name: "Agents' chat history", bytes: 3.2 * GB, parts: { "Claude Code": 2.1, Codex: 0.9, Cursor: 0.2 } },
};

export const diskOthersCommands: CommandMap = {
  disk_others: (): OtherLine[] => Object.entries(OTHERS).map(([id, { name, parts }]) => ({ id, name, parts: !!parts })),
  disk_other_parts: ({ id }): OtherPart[] =>
    Object.entries(OTHERS[String(id)]?.parts ?? {}).map(([name, gb]) => {
      const p = id === "projects" ? project(name) : undefined;
      const bytes = id === "docker" ? gb * GB : null;
      return { id: `${id}/${name}`, name: p?.label ?? name, bytes, project: p?.name ?? null, archived: !!p && !demoListed(p.name, p.parentName) };
    }),
  disk_other_size: async ({ id }) => {
    await wait(250);
    const [line, part] = String(id).split("/");
    const found = OTHERS[line!];
    return (part ? (found?.parts?.[part] ?? 0) * GB : found?.bytes) ?? null;
  },
};

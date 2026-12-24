import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ files: {} as Record<string, string> }));

vi.mock("../bridge/commands", () => ({
  ReadConfig: async () => h.files.project,
  SaveConfig: async (_name: string, content: string) => void (h.files.project = content),
  ReadRepoConfig: async () => h.files.repo,
  SaveRepoConfig: async (_name: string, content: string) => void (h.files.repo = content),
  ReadGlobalConfig: async () => h.files.global,
  SaveGlobalConfig: async (content: string) => void (h.files.global = content),
  PeerInvoke: vi.fn(),
}));

import { editAllLayers, editGlobalDoc, editProjectDoc, editRepoDoc, globalLayer, projectLayer, repoLayer } from "./yamlQueue";

const CONFIG = `# Ask before changing ports
services:
  web:
    cmd: node web.js
    dependsOn: [api]
actions:
  report:
    cmd: node report.js --from 2026-01-01 --columns date,customer,amount,status --sort amount --limit 50 --format table
`;

beforeEach(() => {
  h.files = { project: "", repo: "", global: "" };
});

describe("config edits", () => {
  it("change only the lines they touch", async () => {
    h.files = { project: CONFIG, repo: CONFIG, global: CONFIG };
    const moved = `${CONFIG}    position: 3\n`;
    await editProjectDoc("app", (doc) => doc.setIn(["actions", "report", "position"], 3));
    await editRepoDoc("app", (doc) => doc.setIn(["actions", "report", "position"], 3));
    await editGlobalDoc((doc) => doc.setIn(["actions", "report", "position"], 3));
    expect(h.files).toEqual({ project: moved, repo: moved, global: moved });
  });

  it("leave a layer they don't change unsaved, and the others as written", async () => {
    h.files = { project: CONFIG, repo: "name:   app\n", global: CONFIG };
    await editAllLayers([projectLayer("app"), repoLayer("app"), globalLayer], (doc) => {
      if (!doc.hasIn(["actions", "report"])) return false;
      doc.setIn(["actions", "report", "position"], 1);
      return true;
    });
    const moved = `${CONFIG}    position: 1\n`;
    expect(h.files).toEqual({ project: moved, repo: "name:   app\n", global: moved });
  });

  it.each(["", "{}\n"])("write an empty config (%j) without braces", async (empty) => {
    h.files.global = empty;
    await editGlobalDoc((doc) => doc.setIn(["actions", "check", "cmd"], "npm test"));
    expect(h.files.global).toBe("actions:\n  check:\n    cmd: npm test\n");
  });
});

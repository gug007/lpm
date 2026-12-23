import { beforeEach, describe, expect, it, vi } from "vitest";
import YAML from "yaml";

const files = vi.hoisted(() => ({ project: "", repo: "", global: "" }));

vi.mock("../bridge/commands", () => ({
  PeerInvoke: vi.fn(),
  ReadConfig: async () => files.project,
  ReadRepoConfig: async () => files.repo,
  ReadGlobalConfig: async () => files.global,
  SaveConfig: async (_: string, content: string) => void (files.project = content),
  SaveRepoConfig: async (_: string, content: string) => void (files.repo = content),
  SaveGlobalConfig: async (content: string) => void (files.global = content),
}));

const { replaceAction } = await import("./actionConfig");

describe("editing an action written as `name: command`", () => {
  beforeEach(() => {
    files.project = "name: shop\n";
    files.repo = "";
    files.global = "";
  });

  it("saves the new fields and keeps the command", async () => {
    files.project = "name: shop\nactions:\n  test: npm test\n  lint: npm run lint\n";
    await replaceAction("shop", "test", { set: { label: "Tests", confirm: true }, remove: ["cwd"] });
    expect(YAML.parse(files.project)).toEqual({
      name: "shop",
      actions: { test: { cmd: "npm test", label: "Tests", confirm: true }, lint: "npm run lint" },
    });
  });

  it("saves a new command", async () => {
    files.project = "name: shop\nterminals:\n  logs: tail -f app.log\n";
    await replaceAction("shop", "logs", { set: { cmd: "tail -F app.log" }, remove: [] });
    expect(YAML.parse(files.project).terminals).toEqual({ logs: { cmd: "tail -F app.log" } });
  });

  it("goes to the repo file that defines it, not to a position kept in the project file", async () => {
    files.project = "name: shop\nactions:\n  test:\n    position: 2\n";
    files.repo = "actions:\n  test: npm test\n";
    const project = files.project;
    await replaceAction("shop", "test", { set: { label: "Tests" }, remove: [] });
    expect(files.project).toBe(project);
    expect(YAML.parse(files.repo)).toEqual({ actions: { test: { cmd: "npm test", label: "Tests" } } });
  });
});

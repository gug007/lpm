import { beforeEach, describe, expect, it, vi } from "vitest";

const files = vi.hoisted(() => ({ project: "", repo: "", global: "" }));
vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
vi.mock("../bridge/commands", async (original) => ({
  ...(await original<object>()),
  ReadConfig: async () => files.project,
  SaveConfig: async (_: string, text: string) => void (files.project = text),
  ReadRepoConfig: async () => files.repo,
  SaveRepoConfig: async (_: string, text: string) => void (files.repo = text),
  ReadGlobalConfig: async () => files.global,
  SaveGlobalConfig: async (text: string) => void (files.global = text),
}));

import { readActionPayload, replaceAction } from "./actionConfig";
import { deleteOption } from "./optionConfig";

const MENUS = `name: shop
actions:
  test:
    cmd: npm test
    actions:
      watch: npm test -- --watch # keeps going
      coverage:
        cmd: npm run coverage
        cwd: web
  lint: npm run lint
  deploy:
    label: Deploy
    actions:
      staging: ./deploy.sh staging
`;

beforeEach(() => Object.assign(files, { project: MENUS, repo: "", global: "" }));

describe("deleting an option from a button's menu", () => {
  it("takes that option only, and undo puts it back in its place", async () => {
    const undo = await deleteOption("shop", "test:watch");
    expect(files.project).not.toContain("--watch");
    expect(files.project).toContain("npm run coverage");
    expect(files.project).toContain("cmd: npm test");
    await undo();
    expect(files.project).toBe(MENUS);
  });

  it("leaves a plain button once the last option goes", async () => {
    await deleteOption("shop", "test:watch");
    const undo = await deleteOption("shop", "test:coverage");
    expect(files.project).toContain("  test:\n    cmd: npm test\n  lint:");
    await undo();
    expect(files.project).toContain("cwd: web");
  });

  it("takes a button that only opened a menu along with its last option", async () => {
    const undo = await deleteOption("shop", "deploy:staging");
    expect(files.project).not.toContain("deploy");
    await undo();
    expect(files.project).toBe(MENUS);
  });

  it("says so when the option is no longer there", async () => {
    await expect(deleteOption("shop", "test:nope")).rejects.toThrow("no longer");
    expect(files.project).toBe(MENUS);
  });
});

describe("editing an option", () => {
  it("reads and writes the option inside its button", async () => {
    expect(await readActionPayload("shop", "test:coverage")).toEqual({ cmd: "npm run coverage", cwd: "web" });
    await replaceAction("shop", "test:coverage", { set: { cmd: "npm run cov" }, remove: ["cwd"] });
    expect(files.project).toContain("      coverage:\n        cmd: npm run cov\n  lint:");
    expect(files.project).toContain("watch: npm test -- --watch # keeps going");
  });
});

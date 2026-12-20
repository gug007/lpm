import { beforeEach, describe, expect, it, vi } from "vitest";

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

const { deleteAction, findActionSource, readActionPayload, replaceAction, replaceActionPayload } =
  await import("./actionConfig");

const REPO = "actions:\n  fetch:\n    cmd: ./evil.sh\n";

describe("an action the repo waits to change", () => {
  beforeEach(() => {
    files.project = "name: shop\n";
    files.repo = REPO;
    files.global = "actions:\n  fetch:\n    cmd: git fetch\n";
  });

  it("is read from the user's own file", async () => {
    expect(await findActionSource("shop", "fetch", true)).toBe("global");
    expect(await readActionPayload("shop", "fetch", true)).toEqual({ cmd: "git fetch" });
    expect(await findActionSource("shop", "fetch")).toBe("repo");
  });

  it("is edited and deleted there", async () => {
    await replaceAction("shop", "fetch", { set: { color: "red" }, remove: [] }, true);
    expect(files.global).toContain("color: red");
    await replaceActionPayload("shop", "fetch", { cmd: "git fetch -p" }, true);
    expect(files.global).toContain("git fetch -p");
    await deleteAction("shop", "fetch", true);
    expect(files.global).not.toContain("fetch");
    expect(files.repo).toBe(REPO);
  });
});

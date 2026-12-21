import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ locate: vi.fn(), prefix: vi.fn(), viewer: vi.fn(), error: vi.fn() }));
vi.mock("../bridge/commands", () => ({ LocatePath: mocks.locate, GitShowPrefix: mocks.prefix }));
vi.mock("./notifications/toast", () => ({ toast: { error: mocks.error } }));
vi.mock("./store/fileViewer", () => ({ openFileViewer: mocks.viewer }));

import { openRepoFile } from "./repoFileOpen";

const inProject = { kind: "file", path: "", rel: "", leadsOut: false };

describe("openRepoFile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.locate.mockResolvedValue(inProject);
    mocks.prefix.mockResolvedValue("");
  });

  it("opens a file in the project at its line", async () => {
    await openRepoFile("/p", "src/a.ts", { line: 15 });
    expect(mocks.viewer).toHaveBeenCalledWith(
      expect.objectContaining({ absPath: "/p/src/a.ts", line: 15, col: 1, projectRoot: "/p" }),
    );
  });

  it.each([
    ["~/.ssh/config", "/p/~/.ssh/config"],
    ["/etc/passwd", "/p//etc/passwd"],
  ])("reads %s as a name in the project", async (path, absPath) => {
    await openRepoFile("/p", path);
    expect(mocks.locate).toHaveBeenCalledWith("/p", `./${path}`);
    expect(mocks.viewer).toHaveBeenCalledWith(expect.objectContaining({ absPath }));
  });

  it.each(["../../.ssh/config", "src/../../secret", "a\\..\\..\\secret"])("refuses %s", async (path) => {
    await openRepoFile("/p", path);
    expect(mocks.locate).not.toHaveBeenCalled();
    expect(mocks.viewer).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledWith(`Couldn't open ${path}`, {
      description: "It's outside this project.",
    });
  });

  it.each([
    ["apps/web/src/a.ts", "/r/apps/web", "./src/a.ts", "/r/apps/web/src/a.ts"],
    ["packages/ui/b.ts", "/r", "./packages/ui/b.ts", "/r/packages/ui/b.ts"],
    ["~/.ssh/config", "/r", "./~/.ssh/config", "/r/~/.ssh/config"],
  ])("finds %s, named from the top of the repository, from a project below it", async (path, folder, asked, absPath) => {
    mocks.prefix.mockResolvedValue("apps/web/");
    await openRepoFile("/r/apps/web", path, { fromTop: true });
    expect(mocks.locate).toHaveBeenCalledWith(folder, asked);
    expect(mocks.viewer).toHaveBeenCalledWith(expect.objectContaining({ absPath, projectRoot: "/r/apps/web" }));
  });

  it("reads a name from the top as the project's own when git can't say where the project sits", async () => {
    mocks.prefix.mockRejectedValue("not a git repository");
    await openRepoFile("/p", "src/a.ts", { fromTop: true });
    expect(mocks.viewer).toHaveBeenCalledWith(expect.objectContaining({ absPath: "/p/src/a.ts" }));
  });

  it("refuses a checked-out link that leads out of the project", async () => {
    mocks.locate.mockResolvedValue({ ...inProject, leadsOut: true });
    await openRepoFile("/p", "docs/setup.md");
    expect(mocks.viewer).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledOnce();
  });

  it("says why when the project's computer can't be asked", async () => {
    mocks.locate.mockRejectedValue("ssh: connect to host timed out");
    await openRepoFile("/p", "src/a.ts");
    expect(mocks.viewer).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledWith("Couldn't open src/a.ts", {
      description: "ssh: connect to host timed out",
    });
  });
});

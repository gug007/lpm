import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LpmCommand, LpmCommandLists } from "../../lpmCommands";

const store = vi.hoisted(() => ({ save: vi.fn(), load: vi.fn(), remove: vi.fn() }));
vi.mock("../../store/lpmCommands", () => ({
  saveLpmCommand: store.save,
  deleteLpmCommand: store.remove,
  useLpmCommandsStore: { getState: () => ({ load: store.load }) },
}));
const app = vi.hoisted(() => ({ selectProject: vi.fn(), projects: [] as unknown[] }));
vi.mock("../../store/app", () => ({ useAppStore: { getState: () => app } }));
const said = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("../../notifications/toast", () => ({ toast: said }));

import { useCommandsOpen } from "../../store/commandsOpen";
import { copyProjects, countTaken, namesTaken } from "./skillCopy";
import { skillOps } from "./skillOps";

const cmd = (name: string, scope: "global" | "project" = "project", over: Partial<LpmCommand> = {}): LpmCommand => ({
  name,
  scope,
  folder: null,
  body: `Do ${name}.`,
  description: `About ${name}`,
  argumentHint: "",
  ...over,
});

const listsOf = (project: LpmCommand[] | null, global: LpmCommand[] = []): LpmCommandLists => ({
  project: project && { folders: [], commands: project },
  global: { folders: [], commands: global },
  projectError: null,
});

const project = (name: string, over: object = {}) => ({ name, root: `/w/${name}`, ...over });

const ops = (lists: LpmCommandLists) => skillOps({ projectName: "app", lists, draft: null, setDraft: vi.fn() });

beforeEach(() => {
  Object.values(store).forEach((fn) => fn.mockReset());
  Object.values(said).forEach((fn) => fn.mockReset());
  app.selectProject.mockReset();
  app.projects = [
    project("app"),
    project("app-copy", { parentName: "app" }),
    project("site", { label: "Site" }),
    project("old", { archived: true }),
    project("api"),
  ];
});

describe("where a skill can be copied", () => {
  it("lists the other projects in sidebar order, without this one's copies", () => {
    expect(copyProjects("app").map((p) => p.value)).toEqual(["site", "api"]);
    expect(copyProjects("app-copy").map((p) => p.value)).toEqual(["site", "api"]);
  });

  it("counts a name taken in any case, by a skill not made in lpm too", () => {
    const lists = listsOf([cmd("Ship")]);
    lists.project!.others = [{ name: "lint" } as never];
    const taken = namesTaken(lists, "project");
    expect(countTaken([cmd("ship"), cmd("LINT"), cmd("new")], taken)).toBe(2);
    expect(countTaken([cmd("ship")], undefined)).toBe(0);
  });
});

describe("copying", () => {
  it("copies to another project as it is and offers to open it there", async () => {
    const skill = cmd("ship", "project", { folder: "Git", agentsCanUse: true });
    store.load.mockResolvedValue(listsOf([]));
    await ops(listsOf([skill])).copyTo([skill], { scope: "project", project: "site" });
    expect(store.save).toHaveBeenCalledWith(
      "site",
      { scope: "project", folder: "Git", name: "ship", description: "About ship", body: "Do ship.", agentsCanUse: true },
      null,
    );
    expect(store.remove).not.toHaveBeenCalled();
    expect(said.success).toHaveBeenCalledWith("Copied /ship to Site.", expect.objectContaining({ action: expect.anything() }));

    said.success.mock.calls[0][1].action.onClick();
    expect(app.selectProject).toHaveBeenCalledWith("site");
    expect(useCommandsOpen.getState().open?.project).toBe("site");
    expect(useCommandsOpen.getState().take("skill", "site")).toMatchObject({ scope: "project", name: "ship" });
  });

  it("leaves a name the project has alone, and copies the rest", async () => {
    const skills = [cmd("ship"), cmd("test"), cmd("lint")];
    store.load.mockResolvedValue(listsOf([cmd("Ship")]));
    await ops(listsOf(skills)).copyTo(skills, { scope: "project", project: "site" });
    expect(store.save.mock.calls.map((c) => c[1].name)).toEqual(["test", "lint"]);
    expect(said.success).toHaveBeenCalledWith("Copied 2 skills to Site.", expect.anything());
    expect(said.info).toHaveBeenCalledWith("Site already has /ship.");
  });

  it("copies to Global from this project's own lists, without reading them again", async () => {
    const skills = [cmd("ship"), cmd("commit", "global")];
    await ops(listsOf([skills[0]], [skills[1]])).copyTo(skills, { scope: "global" });
    expect(store.load).not.toHaveBeenCalled();
    expect(store.save.mock.calls.map((c) => [c[0], c[1].scope, c[1].name])).toEqual([["app", "global", "ship"]]);
  });

  it("copies nothing to a project whose skills can't be read", async () => {
    store.load.mockResolvedValue(null);
    await ops(listsOf([cmd("ship")])).copyTo([cmd("ship")], { scope: "project", project: "api" });
    expect(store.save).not.toHaveBeenCalled();
    expect(said.error).toHaveBeenCalledWith("Couldn't read the skills of api.");
  });
});

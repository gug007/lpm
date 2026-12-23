import { describe, expect, it, vi } from "vitest";

vi.mock("../bridge/commands", () => ({}));
vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { claudeSelection } from "./claudeSelection";
import type { ProjectInfo } from "./types";

const project = (name: string, over: Partial<ProjectInfo> = {}) => ({ name, ...over }) as ProjectInfo;
const copy = (name: string, over: Partial<ProjectInfo> = {}) => project(name, { parentName: "lpm", ...over });
const select = (projects: ProjectInfo[], names = projects.map((p) => p.name)) => 
  claudeSelection(new Set(names), projects);

describe("claudeSelection", () => {
  it("reads copies that follow their parent as on its account", () => {
    const shown = select([project("lpm", { claudeAccount: "work" }), copy("lpm-2")]);
    expect(shown.own).toEqual({ kind: "pin", id: "work" });
    expect(shown.isCopy).toBe(false);
  });

  it("reads projects that set nothing as on the main accounts", () => {
    expect(select([project("lpm"), copy("lpm-2"), project("web")]).own).toEqual({ kind: "main" });
  });

  it("has no choice to show for projects that differ", () => {
    expect(select([project("lpm"), project("web", { claudeAccount: "work" })]).own).toBeNull();
    expect(
      select([project("a", { claudeAccounts: ["x", "y"] }), project("b", { claudeAccounts: ["y", "x"] })]).own,
    ).toBeNull();
  });

  it("lets a selection of copies follow their parent", () => {
    const projects = [project("lpm", { claudeAccount: "" }), copy("lpm-2"), copy("lpm-3")];
    expect(select(projects, ["lpm-2", "lpm-3"])).toMatchObject({
      own: { kind: "parent" },
      isCopy: true,
      parent: { kind: "pin", id: "" },
    });
  });

  it("names no parent's choice when the parents differ", () => {
    const projects = [
      project("lpm", { claudeAccount: "work" }),
      project("web"),
      copy("lpm-2"),
      project("web-2", { parentName: "web" }),
    ];
    expect(select(projects, ["lpm-2", "web-2"])).toMatchObject({ isCopy: true, parent: null });
  });

  it("leaves SSH projects out, and says so", () => {
    const projects = [project("web"), project("box", { isRemote: true })];
    expect(select(projects)).toMatchObject({ names: ["web"], note: "1 SSH project won't change" });
    expect(select(projects, ["box"]).names).toEqual([]);
  });

  it("has nothing to change while nothing is selected", () => {
    expect(select([project("web")], [])).toMatchObject({ names: [], own: null, isCopy: false });
  });
});

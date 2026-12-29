import { describe, expect, it, vi } from "vitest";

vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { choiceOffAccount, claudeAccountProjects, codexAccountProjects, codexChoiceOffAccount } from "./accountProjects";
import type { ProjectInfo } from "./types";

const projects = [
  { name: "shop", claudeAccount: "work", codexAccount: "team" },
  { name: "shop-2", parentName: "shop" },
  { name: "docs", label: "Docs site", claudeAccounts: ["work", "client"] },
  { name: "api" },
  { name: "api-2", parentName: "api", claudeAccount: "work", codexAccount: "team" },
  { name: "mine", claudeAccount: "" },
  { name: "box", isRemote: true, claudeAccount: "work" },
  { name: "peer-abcdef12-far", claudeAccount: "work" },
] as ProjectInfo[];

const nameOf = (id: string) => ({ default: "Main login", work: "Work", client: "Client", team: "Team" })[id] ?? id;
const find = (name: string) => projects.find((p) => p.name === name)!;
const codex = [{ id: "team", label: "Team" }];

describe("claudeAccountProjects", () => {
  it("ticks this computer's projects that always use the account and says what the others use", () => {
    expect(claudeAccountProjects("work", null, projects, nameOf)).toEqual([
      { name: "shop", label: "shop", on: true, uses: "Work" },
      { name: "shop-2", label: "shop-2", on: true, uses: "Work" },
      { name: "docs", label: "Docs site", on: false, uses: "Work, then Client" },
      { name: "api", label: "api", on: false, uses: "Same as Settings" },
      { name: "api-2", label: "api-2", on: true, uses: "Work" },
      { name: "mine", label: "mine", on: false, uses: "Main login" },
    ]);
  });

  it("lists a paired computer's own", () => {
    const far = claudeAccountProjects("work", "abcdef12", projects, nameOf);
    expect(far.map((p) => [p.name, p.on])).toEqual([["peer-abcdef12-far", true]]);
  });
});

describe("choiceOffAccount", () => {
  it("goes back to the accounts from Settings", () => {
    expect(choiceOffAccount(find("shop"), projects)).toEqual({ kind: "main" });
    expect(choiceOffAccount(find("shop-2"), projects)).toEqual({ kind: "main" });
  });

  it("has a copy follow a parent that uses them", () => {
    expect(choiceOffAccount(find("api-2"), projects)).toEqual({ kind: "parent" });
  });
});

describe("Codex", () => {
  it("ticks the projects on the account, their copies too", () => {
    const list = codexAccountProjects("team", null, projects, codex, nameOf);
    expect(list.filter((p) => p.on).map((p) => p.name)).toEqual(["shop", "shop-2", "api-2"]);
    expect(list.find((p) => p.name === "api")?.uses).toBe("Main login");
  });

  it("goes back to the main login", () => {
    expect(codexChoiceOffAccount(find("shop"), projects, codex)).toBe("");
    expect(codexChoiceOffAccount(find("shop-2"), projects, codex)).toBe("");
    expect(codexChoiceOffAccount(find("api-2"), projects, codex)).toBeNull();
  });
});

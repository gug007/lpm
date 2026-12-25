// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectInfo } from "../types";

const row = (name: string, over: Partial<ProjectInfo> = {}) =>
  ({ name, root: `/@peer-aaaaaaaa/code/${name}`, running: true, statusEntries: [{}], ...over }) as ProjectInfo;
const paired = (connected: boolean) => [{ slug: "aaaaaaaa", connected }];

async function load() {
  vi.resetModules();
  return import("./awayProjects");
}

beforeEach(() => localStorage.clear());

describe("what a computer listed last", () => {
  it("keeps names and places only, and survives a restart of lpm", async () => {
    const before = await load();
    before.rememberPeerProjects("aaaaaaaa", [row("peer-aaaaaaaa-web", { label: "Web" })]);
    const after = await load();
    expect(after.useAwayProjects.getState().bySlug.aaaaaaaa.projects).toEqual([
      { name: "peer-aaaaaaaa-web", root: "/@peer-aaaaaaaa/code/peer-aaaaaaaa-web", label: "Web" },
    ]);
  });

  it("goes with the computer once it is no longer paired", async () => {
    const away = await load();
    away.rememberPeerProjects("aaaaaaaa", [row("peer-aaaaaaaa-web")]);
    away.notePeers(paired(false));
    expect(away.useAwayProjects.getState().bySlug.aaaaaaaa).toBeTruthy();
    away.notePeers([]);
    expect(away.useAwayProjects.getState().bySlug).toEqual({});
    expect((await load()).useAwayProjects.getState().bySlug).toEqual({});
  });

  it("is current from the app's own list holding it until it drops", async () => {
    const away = await load();
    const current = () => away.useAwayProjects.getState().current;
    away.notePeers(paired(true));
    away.noteListed(["aaaaaaaa"]);
    expect(current()).toEqual({ aaaaaaaa: true });
    away.notePeers(paired(false));
    expect(current()).toEqual({});
    away.noteListed(["aaaaaaaa"]);
    expect(current()).toEqual({});
  });

  it("knows a project gone there from one not listed yet", async () => {
    const away = await load();
    const gone = () => away.isGoneThere(away.useAwayProjects.getState(), "aaaaaaaa", "peer-aaaaaaaa-web");
    expect(gone()).toBe(false);
    away.rememberPeerProjects("aaaaaaaa", [row("peer-aaaaaaaa-web")]);
    expect(gone()).toBe(false);
    away.rememberPeerProjects("aaaaaaaa", [row("peer-aaaaaaaa-api")]);
    expect(gone()).toBe(true);
  });

  it("folds a folder here only", async () => {
    const away = await load();
    away.rememberPeerFolders("aaaaaaaa", { order: ["group:g"], groups: [{ id: "g", name: "Work", members: [] }] });
    away.toggleAwayFolder("aaaaaaaa", "g");
    expect(away.useAwayProjects.getState().bySlug.aaaaaaaa.folders?.groups[0].collapsed).toBe(true);
  });

  it("starts empty over a damaged store", async () => {
    localStorage.setItem("lpm-peer-last-projects", '{"aaaaaaaa":{"projects":"x"},"bbbbbbbb":null}');
    expect((await load()).useAwayProjects.getState().bySlug).toEqual({});
  });
});

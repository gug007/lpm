import { describe, expect, it, vi } from "vitest";
import { portsLookedAt } from "../portLooks";
import type { ProjectInfo } from "../types";
import { queryTokens, rankItems, scoreItem, titleParts } from "./match";
import { flatRows, searchPalette, withMoreRows } from "./search";
import { awayProjectItems, projectItems } from "./sources/projects";
import { actionItems } from "./sources/actions";
import { serviceItems } from "./sources/services";
import { tabItems } from "./sources/tabs";
import type { PaletteItem } from "./types";

const noop = { label: "Open", run: () => {} };

function item(id: string, over: Partial<PaletteItem> = {}): PaletteItem {
  return { id, kind: "project", title: id, open: noop, ...over };
}

function project(name: string, over: Partial<ProjectInfo> = {}): ProjectInfo {
  return { name, root: `/code/${name}`, running: false, services: [], allServices: [], ...over } as ProjectInfo;
}

describe("scoreItem", () => {
  const score = (title: string, query: string, over: Partial<PaletteItem> = {}) =>
    scoreItem(item(title, over), queryTokens(query))?.score ?? null;

  it("ranks exact over prefix over word start over inside over loose", () => {
    const exact = score("web", "web")!;
    const prefix = score("website", "web")!;
    const word = score("my web", "web")!;
    const inside = score("cobweb", "web")!;
    const loose = score("deploy", "dpl")!;
    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(word);
    expect(word).toBeGreaterThan(inside);
    expect(inside).toBeGreaterThan(loose);
  });

  it("needs every word somewhere", () => {
    expect(score("api", "api web")).toBeNull();
    expect(score("api", "api web", { detail: "copy of web" })).not.toBeNull();
  });

  it("leaves scattered letters alone", () => {
    expect(score("a long title with plenty", "ay")).toBeNull();
    expect(score("Keep awake on battery", "web")).toBeNull();
  });

  it("finds a service by its port", () => {
    expect(score("web", "3000", { keywords: "npm run dev 3000 localhost:3000" })).not.toBeNull();
  });

  it("marks where the title holds the words", () => {
    const scored = scoreItem(item("Start api"), queryTokens("api"))!;
    expect(titleParts("Start api", scored.ranges)).toEqual([
      { text: "Start ", match: false },
      { text: "api", match: true },
    ]);
  });
});

describe("what All leaves out of a kind", () => {
  const settings = (n: number) =>
    Array.from({ length: n }, (_, i) => item(`sound ${i}`, { kind: "setting" }));

  it("counts them and ends the kind with a row that lists them all", () => {
    const toScope = vi.fn();
    const items = [...settings(6), ...Array.from({ length: 7 }, (_, i) => item(`sound go ${i}`, { kind: "command" }))];
    const groups = withMoreRows(searchPalette(items, "sound", "all"), toScope);
    const setting = groups.find((g) => g.kind === "setting")!;
    expect(setting.total).toBe(6);
    expect(setting.rows).toHaveLength(6);
    const last = setting.rows[5].item;
    expect(last).toMatchObject({ title: "Show all 6", detail: "in Settings", stay: true });
    last.open.run();
    expect(toScope).toHaveBeenLastCalledWith("settings");
    expect(flatRows(searchPalette(items, "sound", "settings"))).toHaveLength(6);

    const go = groups.find((g) => g.kind === "command")!.rows.at(-1)!.item;
    expect(go).toMatchObject({ title: "Show all 7", detail: "in Actions" });
    go.open.run();
    expect(toScope).toHaveBeenLastCalledWith("actions");
  });

  it("adds nothing to a kind that shows everything", () => {
    const groups = searchPalette(settings(5), "sound", "all");
    expect(groups[0].total).toBeUndefined();
    expect(withMoreRows(groups, vi.fn())).toEqual(groups);
  });
});

describe("searchPalette", () => {
  const items: PaletteItem[] = [
    item("web", { featured: true, boost: 2 }),
    item("api", { featured: true, boost: 5 }),
    item("old"),
    item("api tab", { kind: "tab", featured: true }),
    item("Appearance", { kind: "setting" }),
  ];

  it("shows only featured rows in All before anything is typed, by boost", () => {
    const groups = searchPalette(items, "", "all");
    expect(groups.map((g) => g.kind)).toEqual(["tab", "project"]);
    expect(groups[1].rows.map((r) => r.item.id)).toEqual(["api", "web"]);
  });

  it("shows everything of one kind in a narrower scope, boosted first", () => {
    const rows = flatRows(searchPalette(items, "", "projects"));
    expect(rows.map((r) => r.item.id)).toEqual(["api", "web", "old"]);
  });

  it("puts the kind with the best match first", () => {
    const groups = searchPalette(items, "appearance", "all");
    expect(groups[0].kind).toBe("setting");
  });

  it("keeps five of each kind in All", () => {
    const many = Array.from({ length: 9 }, (_, i) => item(`proj ${i}`));
    expect(flatRows(searchPalette(many, "proj", "all"))).toHaveLength(5);
    expect(flatRows(searchPalette(many, "proj", "projects"))).toHaveLength(9);
  });
});

describe("projectItems", () => {
  it("features the recently opened, not the one on screen", () => {
    const projects = [project("a"), project("b"), project("c")];
    const rows = projectItems(projects, "a", ["a", "c"], { open: vi.fn(), toggle: vi.fn() });
    expect(rows.filter((r) => r.featured).map((r) => r.id)).toEqual(["project:c"]);
  });

  it("names a copy's original and offers start or stop", () => {
    const projects = [project("web"), project("web-2", { parentName: "web", running: true })];
    const toggle = vi.fn();
    const copy = projectItems(projects, null, [], { open: vi.fn(), toggle })[1];
    expect(copy.detail).toMatch(/^copy of /);
    expect(copy.alt?.label).toBe("Stop");
    copy.alt?.run();
    expect(toggle).toHaveBeenCalledWith("web-2");
  });
});

describe("a project of a computer that is away", () => {
  const there = { name: "peer-aaaaaaaa-mobile-app", root: "/@peer-aaaaaaaa/code/mobile-app", label: "mobile-app" };
  const open = vi.fn();
  const items = [
    ...awayProjectItems([there], open, { aaaaaaaa: "Mac Studio" }),
    ...projectItems([project("my-mobile")], null, [], { open: vi.fn(), toggle: vi.fn() }),
  ];
  const found = (query: string) => flatRows(searchPalette(items, query, "all")).map((r) => r.item.title);

  it("is found by its name and its computer's, after the ones that can be used", () => {
    expect(found("mobile")).toEqual(["my-mobile", "mobile-app"]);
    expect(found("studio")).toEqual(["mobile-app"]);
    expect(found("")).toEqual([]);
  });

  it("says it isn't connected and only opens", () => {
    const [row] = items;
    expect(row).toMatchObject({ detail: "on Mac Studio", status: "Not connected", dim: true });
    expect(row.alt).toBeUndefined();
    row.open.run();
    expect(open).toHaveBeenCalledWith("peer-aaaaaaaa-mobile-app");
  });
});

describe("a project on another computer", () => {
  const machines = { aaaaaaaa: "Mac Studio" };
  const over = {
    running: true,
    services: [{ name: "web", cmd: "pnpm dev", port: 0 }],
    allServices: [{ name: "web", cmd: "pnpm dev", port: 0 }],
    actions: [{ name: "test", label: "Run Tests", cmd: "pnpm test" }],
    statusEntries: [{ key: "claude_code_a", value: "Running", priority: 0, timestamp: 0, paneID: "t1" }],
  } as unknown as Partial<ProjectInfo>;
  const projects = [project("saas-app", over), project("peer-aaaaaaaa-saas-app", { ...over, label: "saas-app" })];
  const acts = { open: vi.fn(), toggle: vi.fn() };
  const service = { show: vi.fn(), start: vi.fn(), restart: vi.fn(), stop: vi.fn(), openPage: vi.fn() };

  it("says which one, in every kind of row", () => {
    expect(projectItems(projects, null, [], acts, machines).map((r) => r.detail)).toEqual([undefined, "on Mac Studio"]);
    expect(serviceItems(projects, null, service, machines).map((r) => `${r.title}: ${r.detail}`)).toEqual([
      "web: saas-app",
      "Stop web: saas-app",
      "web: saas-app on Mac Studio",
      "Stop web: saas-app on Mac Studio",
    ]);
    expect(actionItems(projects, null, { run: vi.fn() }, machines).map((r) => r.detail)).toEqual([
      "saas-app",
      "saas-app on Mac Studio",
    ]);
    const tabs = tabItems(
      { projects, targets: {}, titles: {}, global: { key: "terminals", entries: [] }, now: 0, machines },
      { reveal: vi.fn(), openProject: vi.fn() },
    );
    expect(tabs.map((r) => r.detail)).toEqual(["saas-app", "saas-app on Mac Studio"]);
  });

  it("is found by the computer's name, with the title's match still marked", () => {
    const rows = projectItems(projects, null, [], acts, machines);
    const found = flatRows(searchPalette(rows, "saas studio", "all"));
    expect(found.map((r) => r.item.id)).toEqual(["project:peer-aaaaaaaa-saas-app"]);
    expect(titleParts(found[0].item.title, found[0].ranges).some((part) => part.match && part.text === "saas")).toBe(true);
  });

  it("names one of a computer no longer known plainly", () => {
    expect(projectItems(projects, null, [], acts)[1].detail).toMatch(/^on another /);
  });
});

describe("serviceItems", () => {
  const acts = { show: vi.fn(), start: vi.fn(), restart: vi.fn(), stop: vi.fn(), openPage: vi.fn() };

  it("starts a stopped service and shows a running one", () => {
    const stopped = project("app", { allServices: [{ name: "web", cmd: "npm run dev", port: 3000 }] as ProjectInfo["allServices"] });
    const [row] = serviceItems([stopped], null, acts);
    expect(row.status).toBe("stopped · :3000");
    expect(row.open.label).toBe("Start");
    expect(row.alt).toBeUndefined();

    const running = project("app", {
      running: true,
      allServices: stopped.allServices,
      services: [{ name: "web", cmd: "npm run dev", port: 3000 }] as ProjectInfo["services"],
    });
    const [live] = serviceItems([running], "app", acts);
    expect(live.status).toBe("running · :3000");
    expect(live.open.label).toBe("Show");
    expect(live.featured).toBe(true);
    live.alt?.run();
    expect(acts.restart).toHaveBeenCalledWith("app", "web");
  });

  it("says when a service exited", () => {
    const p = project("app", {
      running: true,
      allServices: [{ name: "worker", cmd: "node w.js" }] as ProjectInfo["allServices"],
      services: [{ name: "worker", cmd: "node w.js", exited: true, exitCode: 1 }] as ProjectInfo["services"],
    });
    const [row] = serviceItems([p], null, acts);
    expect(row.status).toBe("exited 1");
    expect(row.tone).toBe("red");
  });

  it("gives a running service a Stop row, and a stopped one none", () => {
    const p = project("app", {
      running: true,
      allServices: [
        { name: "web", cmd: "npm run dev", port: 3000 },
        { name: "worker", cmd: "node w.js" },
      ] as ProjectInfo["allServices"],
      services: [{ name: "web", cmd: "npm run dev", port: 3000 }] as ProjectInfo["services"],
    });
    const rows = serviceItems([p], null, acts);
    expect(rows.map((r) => r.title)).toEqual(["web", "Open web's page", "Stop web", "worker"]);
    const stop = rows[2];
    expect(stop.open.label).toBe("Stop");
    stop.open.run();
    expect(acts.stop).toHaveBeenCalledWith("app", "web");
  });

  it("opens the page of a running service that has one, found by name, port or browser", () => {
    const all = [
      { name: "web", cmd: "npm run dev", port: 3000 },
      { name: "api", cmd: "node api.js" },
      { name: "db", cmd: "postgres", port: 5432 },
      { name: "docs", cmd: "npm run docs", port: 4000, exited: true },
      { name: "worker", cmd: "node w.js" },
    ] as unknown as ProjectInfo["services"];
    portsLookedAt("app", { api: [3001] });
    const rows = serviceItems([project("app", { running: true, allServices: all, services: all })], null, acts);
    const titles = (query: string) => rankItems(rows, [query]).map(({ item }) => item.title);
    expect(titles("browser")).toEqual(["Open web's page", "Open api's page"]);
    expect(titles("web")).toEqual(["web", "Open web's page", "Stop web"]);
    expect(titles("3001")).toEqual(["Open api's page"]);
    rows.find((r) => r.title === "Open api's page")!.open.run();
    expect(acts.openPage).toHaveBeenCalledWith("app", "api", 3001);
    expect(rows[0].open.label).toBe("Show");
  });
});

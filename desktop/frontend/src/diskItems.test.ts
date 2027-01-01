import { describe, expect, it } from "vitest";
import {
  afterCleaning,
  cleaningPlan,
  cleaningSteps,
  groupRows,
  sizeOrder,
  itemNote,
  keepPlace,
  leftAloneTitle,
  recentBytes,
  type DiskItem,
} from "./diskItems";
import { formatDisk } from "./formatDisk";
import { NO_PICKS, type DiskPicks } from "./diskPicks";

const GB = 1e9;

function item(id: string, over: Partial<DiskItem> = {}): DiskItem {
  const [kind, name = ""] = id.split("/");
  const groups = { build: "build", packages: "packages", run: "runs", cache: "caches", simulator: "simulators", copy: "copies" };
  const group = groups[kind as keyof typeof groups] as DiskItem["group"];
  const project = ["build", "packages", "copies"].includes(group) ? name : null;
  return { id, group, name, project, bytes: GB, usedAt: null, tick: true, ...over };
}

const ids = (items: { id: string }[]) => items.map((i) => i.id);
const picks = (chosen: Record<string, boolean>): DiskPicks => ({
  groups: {},
  items: Object.fromEntries(Object.entries(chosen).map(([id, on]) => [id, { group: item(id).group, on, at: 0 }])),
});

describe("groupRows", () => {
  it("lists groups in the page's order, biggest item first, and drops empty ones", () => {
    const rows = groupRows([item("cache/npm"), item("build/web"), item("build/api", { bytes: 3 * GB })], NO_PICKS);
    expect(rows.map((g) => g.id)).toEqual(["build", "caches"]);
    expect(ids(rows[0]!.items)).toEqual(["build/api", "build/web"]);
    expect(rows[0]).toMatchObject({ bytes: 4 * GB, chosen: 4 * GB, state: "all" });
  });

  it("puts the biggest groups first, and below them the ones that can't be restored", () => {
    const sized = { "build/web": 1, "cache/npm": 8, "packages/web": 2, "simulator/a": 5, "copy/web-2": 9, "run/a": 3 };
    const items = Object.entries(sized).map(([id, n]) => item(id, { bytes: n * GB }));
    const order = sizeOrder(groupRows(items, NO_PICKS));
    const rows = (over: DiskPicks) => groupRows(items, over, order).map((g) => g.id);
    const sorted = ["caches", "runs", "build", "packages", "copies", "simulators"];
    expect(rows(NO_PICKS)).toEqual(sorted);
    expect(rows(picks({ "simulator/a": true, "build/web": false }))).toEqual(sorted);
    expect(groupRows(items, NO_PICKS, ["packages", "caches"]).map((g) => g.id)).toEqual([
      ...["caches", "build", "runs", "packages", "simulators", "copies"],
    ]);
  });

  it("leaves packages, simulators and copies to the person", () => {
    const rows = groupRows(["packages/web", "simulator/a", "copy/web-2", "cache/npm", "run/a", "build/web"].map((id) => item(id)), NO_PICKS);
    expect(rows.filter((g) => g.safe).map((g) => g.id)).toEqual(["build", "runs", "caches"]);
    expect(rows.filter((g) => !g.safe).map((g) => g.id)).toEqual(["packages", "simulators", "copies"]);
    expect(rows.filter((g) => g.gone).map((g) => g.id)).toEqual(["simulators", "copies"]);
  });

  it("follows what lpm picked until someone says otherwise", () => {
    const items = [item("build/web"), item("build/api", { tick: false })];
    expect(groupRows(items, NO_PICKS)[0]).toMatchObject({ state: "some", chosen: GB });
    expect(groupRows(items, picks({ "build/web": false }))[0]).toMatchObject({ state: "none", chosen: 0 });
    expect(groupRows(items, picks({ "build/api": true }))[0]).toMatchObject({ state: "all" });
  });

  it("counts what a picked copy holds once", () => {
    const items = [
      item("build/web-2"),
      item("build/web"),
      item("packages/web-2"),
      item("copy/web-2", { bytes: 5 * GB, tick: false }),
    ];
    expect(ids(cleaningPlan(groupRows(items, NO_PICKS)))).toEqual(["build/web-2", "build/web", "packages/web-2"]);
    const rows = groupRows(items, picks({ "copy/web-2": true }));
    expect(ids(cleaningPlan(rows))).toEqual(["build/web", "copy/web-2"]);
    expect(rows.reduce((n, g) => n + g.chosen, 0)).toBe(6 * GB);
  });

  it("doesn't list the pictures of a simulator that goes anyway", () => {
    const items = [
      item("simulator/a", { tick: false, bytes: 5 * GB }),
      item("previews/a", { group: "previews", tick: false, within: "simulator/a" }),
      item("previews/b", { group: "previews", tick: false, within: "simulator/b" }),
    ];
    expect(ids(groupRows(items, NO_PICKS).flatMap((g) => g.items))).toEqual(["previews/a", "previews/b", "simulator/a"]);
    const rows = groupRows(items, picks({ "simulator/a": true, "previews/a": true, "previews/b": true }));
    expect(ids(cleaningPlan(rows))).toEqual(["previews/b", "simulator/a"]);
    expect(ids(afterCleaning(items, { "simulator/a": { freed: 5 * GB, problem: null } }))).toEqual(["previews/b"]);
  });

  it("counts old builds once, with or without the folder they are in", () => {
    const items = [
      item("build/web/target", { project: "web", bytes: 9 * GB, tick: false }),
      item("build/web/target/old-builds", { project: "web", bytes: 4 * GB, within: "build/web/target" }),
    ];
    expect(groupRows(items, NO_PICKS)[0]).toMatchObject({ bytes: 9 * GB, chosen: 4 * GB, state: "some" });
    const all = groupRows(items, picks({ "build/web/target": true }));
    expect(all[0]).toMatchObject({ bytes: 9 * GB, chosen: 9 * GB, state: "all" });
    expect(ids(cleaningPlan(all))).toEqual(["build/web/target"]);
    const left = afterCleaning(items, { "build/web/target/old-builds": { freed: 4 * GB, problem: null } });
    expect(left.map((i) => [i.id, i.bytes])).toEqual([["build/web/target", 5 * GB]]);
  });

  it("never picks one that can't go now", () => {
    const items = [item("simulator/a", { tick: false, busy: "Open now" }), item("simulator/b", { tick: false })];
    const [group] = groupRows(items, picks({ "simulator/a": true, "simulator/b": true }));
    expect(group).toMatchObject({ state: "all", chosen: GB, bytes: 2 * GB });
    expect(ids(cleaningPlan([group!]))).toEqual(["simulator/b"]);
  });

  it("names the caches it found", () => {
    const [caches] = groupRows([item("cache/npm", { name: "npm" }), item("cache/go", { name: "Go", bytes: 1 })], NO_PICKS);
    expect(caches!.text).toBe("Kept by npm and Go to install faster");
  });
});

describe("recentBytes", () => {
  const now = 100 * 86_400_000;
  const at = (daysAgo: number) => 100 * 86_400 - daysAgo * 86_400;
  const own = [
    item("build/web", { usedAt: at(9) }),
    item("build/api", { usedAt: at(0.5), tick: false }),
    item("build/game", { usedAt: at(0.5), tick: false, note: "Unity can take hours to make it again" }),
  ];
  const left = (items: DiskItem[], chosen = NO_PICKS) => recentBytes(groupRows(items, chosen)[0]!, chosen, now);

  it("says how much was left out for being used in the last day, and nothing else", () => {
    expect(left(own)).toBe(GB);
    expect(left([own[0]!, own[2]!])).toBe(0);
  });

  it("says nothing of a full group, or once someone chose", () => {
    expect(left([own[0]!])).toBe(0);
    expect(left(own, picks({ "build/web": true }))).toBe(0);
    expect(left(own, picks({ "run/1": false }))).toBe(GB);
  });
});

describe("cleaningSteps", () => {
  const plan = [item("build/web"), item("build/api"), item("cache/npm"), item("packages/web")];
  const statuses = (results: Parameters<typeof cleaningSteps>[1], over: boolean) =>
    cleaningSteps(plan, results, over).map((s) => s.status);
  const freed = { freed: 2 * GB, problem: null };
  const kept = { freed: 0, problem: "In use." };

  it("shows one group at work and the rest waiting", () => {
    expect(statuses({}, false)).toEqual(["Cleaning…", "Waiting", "Waiting"]);
    expect(statuses({ "build/web": freed }, false)).toEqual(["Cleaning…", "Waiting", "Waiting"]);
    expect(statuses({ "build/web": freed, "build/api": freed }, false)).toEqual(["Freed 4 GB", "Cleaning…", "Waiting"]);
  });

  it("lists the groups in the order they are cleaned", () => {
    const names = cleaningSteps([item("cache/npm"), item("build/web"), item("cache/go")], {}, false).map((s) => s.id);
    expect(names).toEqual(["caches", "build"]);
  });

  it("says what a stopped cleanup never got to", () => {
    expect(statuses({ "build/web": freed }, true)).toEqual(["Freed 2 GB", "Not cleaned", "Not cleaned"]);
    expect(statuses({ "build/web": freed, "build/api": kept, "packages/web": kept }, true)).toEqual([
      "Freed 2 GB",
      "Not cleaned",
      "Not cleaned",
    ]);
  });
});

describe("afterCleaning", () => {
  it("keeps what is still there, at the size it has now", () => {
    const items = [item("build/web"), item("build/api", { bytes: 3 * GB }), item("cache/npm")];
    const left = afterCleaning(items, {
      "build/web": { freed: GB, problem: null },
      "build/api": { freed: GB, problem: "A terminal is open." },
    });
    expect(left.map((i) => [i.id, i.bytes])).toEqual([
      ["build/api", 2 * GB],
      ["cache/npm", GB],
    ]);
  });

  it("drops what went with a copy", () => {
    const items = [item("build/web-2"), item("build/web"), item("copy/web-2")];
    expect(ids(afterCleaning(items, { "copy/web-2": { freed: GB, problem: null } }))).toEqual(["build/web"]);
    expect(ids(afterCleaning(items, { "copy/web-2": { freed: 0, problem: "No." } }))).toHaveLength(3);
  });
});

describe("keepPlace", () => {
  it("is all of a project, or a download cache", () => {
    const places = ["build/web", "packages/web", "copy/web-2", "cache/npm", "run/a", "simulator/a"].map((id) => keepPlace(item(id)));
    expect(places).toEqual(["project/web", "project/web", "project/web-2", "cache/npm", null, null]);
  });
});

describe("wording", () => {
  it("says what stops working or why it can't go instead of when it was used", () => {
    expect(itemNote(item("runtime/a", { group: "runtimes", usedAt: 1, note: "iPad mini stops working" }), 1e12)).toBe(
      "iPad mini stops working",
    );
    expect(itemNote(item("simulator/a", { usedAt: 1, busy: "Open now" }), 1e12)).toBe("Open now");
  });

  it("says of a worktree what is only there, and when it last changed", () => {
    const tree = (over: Partial<DiskItem>) =>
      itemNote(item("worktree/web/fix", { group: "worktrees", usedAt: 1e9 - 30 * 86_400, ...over }), 1e12);
    expect(tree({ busy: "12 files not committed", note: "Has a .env of its own" })).toBe(
      "12 files not committed · Changed 4 weeks ago",
    );
    expect(tree({ note: "Has a .env of its own" })).toBe("Has a .env of its own · Changed 4 weeks ago");
    expect(tree({})).toBe("Changed 4 weeks ago");
  });

  it("names each tool with a cache once, and only counts the smallest of many", () => {
    const text = (...names: string[]) =>
      groupRows(names.map((name, i) => item(`cache/${i}`, { name, bytes: GB * (names.length - i) })), NO_PICKS)[0]!.text;
    expect(text("Go", "Cargo", "Go")).toBe("Kept by Go and Cargo to install faster");
    expect(text("Go", "npm", "Cargo", "pip", "uv", "Bun")).toBe("Kept by Go, npm, Cargo, pip and 2 more to install faster");
  });

  it("says what the projects in use hold once that is known", () => {
    const left = ["project/web", "project/api"].map((id) => ({ id, name: id, why: "", inUse: true }));
    expect(leftAloneTitle(left, { "project/web": 2 * GB, "project/api": 3 * GB })).toBe(
      "2 projects are in use, so lpm leaves them alone. 5 GB can go once nothing is using them",
    );
    expect(leftAloneTitle(left, { "project/web": 0 })).toBe("2 projects are in use, so lpm leaves them alone");
  });

  it("writes sizes the way the system does", () => {
    expect([14.06 * GB, 57 * GB, 123.4 * GB, 0, 850e6, 1.5e12, 999.9e6].map(formatDisk)).toEqual([
      "14.1 GB",
      "57 GB",
      "123 GB",
      "0 MB",
      "850 MB",
      "1.5 TB",
      "1 GB",
    ]);
  });

  it("says when each thing was last used", () => {
    const now = 1_800_000_000_000;
    const daysAgo = (days: number) => now / 1000 - days * 86_400;
    const note = (days: number) => itemNote(item("build/web", { usedAt: daysAgo(days) }), now);
    expect([0.5, 1, 6, 21, 54, 70].map(note)).toEqual([
      "Used in the last day",
      "Used 1 day ago",
      "Used 6 days ago",
      "Used 3 weeks ago",
      "Used 7 weeks ago",
      "Used 2 months ago",
    ]);
    expect(itemNote(item("cache/npm"), now)).toBe("All projects");
    expect(itemNote(item("cache/xcode", { group: "build", usedAt: daysAgo(3) }), now)).toBe("All projects, used 3 days ago");
    expect(itemNote(item("copy/web-2", { mergedIn: 212 }), now)).toBe("Merged in #212");
  });

  it("says why things are left alone only when that is true of all of them", () => {
    const left = (id: string, reason = { why: "Its services are running", inUse: true }) => ({ id, name: id, ...reason });
    expect(leftAloneTitle([left("project/web")])).toBe("1 project is in use, so lpm leaves it alone");
    expect(leftAloneTitle([left("project/web"), left("cache/npm")])).toBe("2 things are in use, so lpm leaves them alone");
    expect(leftAloneTitle([left("project/web"), left("project/api", { why: "It couldn't be read", inUse: false })])).toBe("lpm leaves 2 projects alone");
  });
});

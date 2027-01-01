// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NO_HISTORY, type DoneCommand, type Period, type WorkHistory } from "../workHistory";
import type { SharedWork, SharingComputer, WorkCommand } from "../workSharing";

const bridge = vi.hoisted(() => ({
  rows: [] as SharingComputer[],
  waiting: [] as WorkCommand[],
  sparing: null as SharedWork["sparing"],
  past: {} as Partial<Record<Period, WorkHistory>>,
  finished: 0,
  history: vi.fn(),
  output: vi.fn(),
  list: vi.fn(),
  set: vi.fn(),
  use: vi.fn(),
  spare: vi.fn(),
  stop: vi.fn(),
  events: new Map<string, (payload: unknown) => void>(),
  peers: null as null | ((peers: { slug: string; alias: string }[]) => void),
}));
vi.mock("../../bridge/commands", () => ({
  WorkSharing: bridge.list,
  SetWorkSharing: bridge.set,
  WorkSharingUse: bridge.use,
  SetWorkSparing: bridge.spare,
  StopWork: bridge.stop,
  WorkHistory: bridge.history,
  WorkOutput: bridge.output,
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, cb: (payload: unknown) => void) => {
    bridge.events.set(name, cb);
    return () => bridge.events.delete(name);
  },
}));
vi.mock("../peer/route", () => ({
  watchConnectedPeers: (cb: (peers: { slug: string; alias: string }[]) => void) => {
    bridge.peers = cb;
    cb([{ slug: "1234abcd", alias: "Studio" }]);
    return () => {};
  },
}));
vi.mock("../store/app", () => ({
  useAppStore: { getState: () => ({ projects: [{ name: "web-copy", parentName: "web" }] }) },
}));
vi.mock("../notifications/toast", () => ({ toast: { error: vi.fn() } }));

import { prefixName } from "../peer/markers";
import { toast } from "../notifications/toast";
import { WorkSharingButton } from "./WorkSharingButton";

const row = (id: string, over: Partial<SharingComputer> = {}): SharingComputer => ({
  id,
  name: id === "here" ? "" : id,
  on: true,
  state: "ready",
  platform: "macos",
  running: [],
  always: false,
  canUse: false,
  wake: "",
  ...over,
});
const command = (id: number, text: string, ranMs = 0): WorkCommand => ({ id, command: text, ranMs });

const done = (id: number, over: Partial<DoneCommand> = {}): DoneCommand => ({
  id,
  command: "npm run job",
  on: "mini",
  ranMs: 72_000,
  code: 0,
  output: true,
  ...over,
});

const finished = (list: DoneCommand[], commands = list.length, here = 1, mini = 0): WorkHistory => ({
  commands,
  computers: [
    { id: "here", workMs: here * 60_000 },
    { id: "mini", workMs: mini * 60_000 },
  ],
  tookMs: here * 60_000,
  done: list,
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  bridge.rows = [row("here"), row("mini"), row("air", { state: "offline" })];
  bridge.waiting = [];
  bridge.sparing = null;
  bridge.past = {};
  bridge.history
    .mockReset()
    .mockImplementation(async (_p: string, period: Period) => bridge.past[period] ?? NO_HISTORY);
  bridge.output.mockReset().mockResolvedValue({ text: "", ended: null });
  bridge.list
    .mockReset()
    .mockImplementation(async () => ({
      computers: bridge.rows,
      waiting: bridge.waiting,
      sparing: bridge.sparing,
      finished: bridge.finished,
    }));
  for (const call of [bridge.use, bridge.spare, bridge.stop]) call.mockReset().mockResolvedValue(undefined);
  bridge.set.mockReset().mockImplementation(async (_p: string, id: string, on: boolean) => {
    bridge.rows = bridge.rows.map((r) => (r.id === id ? { ...r, on } : r));
  });
});

afterEach(() => {
  vi.useRealTimers();
  act(() => root.unmount());
  container.remove();
});

const render = (project = "web", active = true) =>
  act(async () => root.render(<WorkSharingButton projectName={project} active={active} />));
const pill = () => container.querySelector("button");
const menu = () => document.querySelector('[role="dialog"]');
const output = () => document.querySelector('section[aria-label^="Output of"]');
const changed = (project: string | null) =>
  act(async () => bridge.events.get("work-sharing-changed")!(project));
const button = (label: string) =>
  [...menu()!.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label)!;
const toggles = () => [...document.querySelectorAll<HTMLButtonElement>('[role="switch"]')];

describe("WorkSharingButton", () => {
  it("stays away until another computer can take work", async () => {
    bridge.rows = [];
    await render();
    expect(pill()).toBeNull();
  });

  it("stays away when the computer the project is on has an older lpm", async () => {
    bridge.list.mockRejectedValue("unknown command");
    await render(prefixName("1234abcd", "web"));
    expect(pill()).toBeNull();
  });

  it("switches a computer off for the project, and keeps the last one on", async () => {
    await render();
    expect(pill()!.textContent).toBe("2 computers");
    await act(async () => pill()!.click());
    expect(toggles()).toHaveLength(2);
    expect(menu()!.textContent).toContain("airOffline");
    await act(async () => toggles()[1].click());
    expect(bridge.set).toHaveBeenCalledWith("web", "mini", false);
    expect(pill()!.textContent).toBe("This Mac only");
    expect(toggles()[0].disabled).toBe(true);
    expect(toggles()[1].disabled).toBe(false);
  });

  it("says the time saved today under its title", async () => {
    const lines = () => [...menu()!.querySelector("h2")!.parentElement!.children].map((line) => line.textContent);
    await render();
    await act(async () => pill()!.click());
    expect(lines()[1]).toBe("No time saved yet today");
    bridge.past.today = finished([], 24, 54, 38);
    await changed("web");
    expect(lines()[1], "no command finished").toBe("No time saved yet today");
    bridge.finished++;
    await changed("web");
    expect(lines()).toEqual([
      "Run heavy work on",
      "38 min saved today",
      "Work is shared evenly between 2 computers",
    ]);
    expect(menu()!.textContent).toContain("This Mac worked54 minmini worked38 min");
    expect(menu()!.textContent).toContain("24 commands, 1 h 32 min of work in 54 min");
  });

  it("lists what is done today, and all of it when asked", async () => {
    bridge.past.today = finished([1, 2, 3, 4].map((n) => done(n, { code: n === 2 ? 1 : 0 })));
    await render();
    await act(async () => pill()!.click());
    const rows = () => [...menu()!.querySelectorAll("button[aria-label$='npm run job']")];
    expect(rows().map((r) => r.getAttribute("aria-label"))).toEqual([
      "Done: npm run job",
      "Failed with code 1: npm run job",
      "Done: npm run job",
    ]);
    expect(rows()[0].textContent).toBe("npm run jobmini1:12");
    await act(async () => button("Show all 4").click());
    expect(rows()).toHaveLength(4);
    await act(async () => button("Show fewer").click());
    expect(rows()).toHaveLength(3);
  });

  it("switches between today, this week and this month", async () => {
    bridge.past.today = finished([done(1, { command: "npm run now" })]);
    bridge.past.month = finished([done(1), done(2), done(3), done(4)], 486, 90, 60);
    await render();
    expect(bridge.history, "nobody looks yet").not.toHaveBeenCalled();
    await act(async () => pill()!.click());
    expect(bridge.history).toHaveBeenCalledTimes(1);
    expect(menu()!.textContent).toContain("Done today");
    await act(async () => button("Month").click());
    expect(bridge.history).toHaveBeenLastCalledWith("web", "month");
    expect(menu()!.textContent).toContain("1 h saved this month");
    expect(menu()!.textContent).toContain("Done this month");
    expect(button("Show last 4")).toBeDefined();
    expect(button("Month").getAttribute("aria-pressed")).toBe("true");
    await act(async () => button("Week").click());
    expect(menu()!.textContent).toContain("No command finished this week");
    expect(menu()!.textContent).not.toContain("Done this");
  });

  it("has no time saved from a computer whose lpm doesn't say", async () => {
    bridge.history.mockRejectedValue("unknown command");
    await render(prefixName("1234abcd", "web"));
    await act(async () => pill()!.click());
    expect(menu()!.textContent).toContain("Studio");
    expect(menu()!.textContent).not.toContain("saved");
  });

  it("opens what a command prints beside the menu, and follows it to its end", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    bridge.rows = [row("here"), row("mini", { running: [command(7, "npm test", 72_000)] })];
    bridge.output.mockResolvedValue({ text: "one\n", ended: null });
    await render();
    await act(async () => pill()!.click());
    await act(async () => button("Output of npm test").click());
    await act(async () => vi.advanceTimersByTimeAsync(0));
    expect(bridge.output).toHaveBeenCalledWith("web", 7);
    expect(output()!.textContent).toContain("mini, 1:12");
    expect(output()!.querySelector("pre")!.textContent).toBe("one");

    bridge.output.mockResolvedValue({ text: "one\n✗ two\n", ended: null });
    await act(async () => bridge.events.get("work-output")!({ project: "web", id: 8 }));
    await act(async () => vi.advanceTimersByTimeAsync(600));
    expect(bridge.output, "another command's news").toHaveBeenCalledTimes(1);
    for (let i = 0; i < 5; i++) await act(async () => bridge.events.get("work-output")!({ project: "web", id: 7 }));
    await act(async () => vi.advanceTimersByTimeAsync(600));
    expect(bridge.output, "once for many").toHaveBeenCalledTimes(2);
    expect(output()!.querySelector("pre")!.textContent).toBe("one✗ two");

    bridge.rows = [row("here"), row("mini")];
    bridge.output.mockResolvedValue({ text: "one\n", ended: { ranMs: 72_000, code: 1 } });
    await changed("web");
    await act(async () => vi.advanceTimersByTimeAsync(600));
    expect(output()!.querySelector("p")!.textContent).toBe("mini, failed after 1:12");
    await changed("web");
    await act(async () => vi.advanceTimersByTimeAsync(600));
    expect(bridge.output, "it is over").toHaveBeenCalledTimes(3);
  });

  it("says how a command ended", async () => {
    bridge.past.today = finished([done(1)]);
    await render();
    await act(async () => pill()!.click());
    const how = async (code: number | null) => {
      bridge.output.mockResolvedValue({ text: "", ended: { ranMs: 72_000, code } });
      await act(async () => button("Done: npm run job").click());
      await vi.waitFor(() => expect(output()!.textContent).toContain("Nothing to show."));
      const said = output()!.querySelector("p")!.textContent;
      await act(async () => button("Done: npm run job").click());
      return said;
    };
    expect(await how(0)).toBe("mini, done in 1:12");
    expect(await how(null)).toBe("mini, stopped after 1:12");
  });

  it("opens the output of a command that is done, while that is kept", async () => {
    bridge.past.today = finished([done(1), done(2, { output: false, command: "old" })]);
    bridge.output.mockResolvedValue(null);
    await render();
    await act(async () => pill()!.click());
    expect(button("Done: old").disabled).toBe(true);
    await act(async () => button("Done: npm run job").click());
    await vi.waitFor(() => expect(output()!.textContent).toContain("isn't kept any more"));
    await act(async () => button("Done: npm run job").click());
    expect(output()).toBeNull();
  });

  it("closes the output first, then the menu", async () => {
    bridge.past.today = finished([done(1)]);
    await render();
    await act(async () => pill()!.click());
    await act(async () => button("Done: npm run job").click());
    await act(async () => output()!.querySelector("p")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })));
    const escape = () => act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    await escape();
    expect([output(), menu() !== null]).toEqual([null, true]);
    expect(bridge.events.has("work-output")).toBe(false);
    await escape();
    expect(menu()).toBeNull();
  });

  it("goes back to what is kept when a change fails", async () => {
    bridge.set.mockRejectedValue("disk full");
    await render();
    await act(async () => pill()!.click());
    await act(async () => toggles()[1].click());
    expect(toast.error).toHaveBeenCalled();
    expect(pill()!.textContent).toBe("2 computers");
  });

  it("follows what the computers run while the project is on screen", async () => {
    await render();
    await act(async () => pill()!.click());
    bridge.rows = [row("here"), row("mini", { running: [command(7, "npm test", 72_000)] })];
    await changed("web");
    expect(menu()!.textContent).toContain("1:12 · npm test");
    await act(async () => button("Stop it on mini").click());
    expect(bridge.stop).toHaveBeenCalledWith("web", [7]);
    await render("web", false);
    expect(menu()).toBeNull();
    expect(bridge.events.size).toBe(0);
  });

  it("shows what waits, and cancels it", async () => {
    bridge.waiting = [1, 2, 3, 4].map((n) => command(n, `npm test ${n}`));
    await render();
    expect(pill()!.textContent).toBe("2 computers · 4 waiting");
    await act(async () => pill()!.click());
    expect(menu()!.textContent).toContain("npm test 1npm test 2npm test 3npm test 4");
    await act(async () => button("Cancel all").click());
    expect(bridge.stop).toHaveBeenCalledWith("web", [1, 2, 3, 4]);
  });

  it("cancels one waiting command, and lists the rest when asked", async () => {
    bridge.waiting = [1, 2, 3, 4, 5, 6, 7].map((n) => command(n, `npm test ${n}`));
    await render();
    await act(async () => pill()!.click());
    expect(menu()!.textContent).toContain("npm test 5and 2 more");
    await act(async () => button("Cancel npm test 2").click());
    expect(bridge.stop).toHaveBeenCalledWith("web", [2]);
    await act(async () => button("and 2 more").click());
    expect(menu()!.textContent).toContain("npm test 6npm test 7");
  });

  it("has one Cancel for the only command waiting", async () => {
    bridge.waiting = [command(1, "npm test")];
    await render();
    await act(async () => pill()!.click());
    expect(button("Cancel")).toBeDefined();
    expect(menu()!.querySelector('[aria-label="Cancel npm test"]')).toBeNull();
  });

  it("makes a computer usable from the menu", async () => {
    bridge.rows = [row("here"), row("mini"), row("studio", { state: "notAllowed", canUse: true })];
    await render();
    await act(async () => pill()!.click());
    bridge.use.mockImplementation(async () => {
      bridge.rows = [row("here"), row("mini"), row("studio")];
    });
    await act(async () => button("Allow: studio").click());
    expect(bridge.use).toHaveBeenCalledWith("web", "studio");
    expect(toggles()).toHaveLength(3);
  });

  it("says when a computer couldn't be made usable", async () => {
    bridge.rows = [row("here"), row("mini", { state: "notAllowed", canUse: true })];
    bridge.use.mockRejectedValue("it didn't answer");
    await render();
    await act(async () => pill()!.click());
    await act(async () => button("Allow: mini").click());
    expect(toast.error).toHaveBeenCalledWith("Couldn't use mini: it didn't answer");
    expect(button("Allow: mini").disabled).toBe(false);
  });

  it("spares this computer on battery, when it has one", async () => {
    await render();
    await act(async () => pill()!.click());
    expect(menu()!.textContent).not.toContain("on battery");
    bridge.sparing = { on: false, onBattery: true };
    await changed(null);
    await act(async () => button("Spare this Mac on battery").click());
    expect(bridge.spare).toHaveBeenCalledWith("web", true);
    expect(menu()!.textContent).toContain("This Mac is on battery, so it goes last");
  });

  it("reads its list again only for its own project, and not while hidden", async () => {
    await render("web-copy");
    expect(bridge.list).toHaveBeenCalledTimes(1);
    await changed("api");
    expect(bridge.list).toHaveBeenCalledTimes(1);
    await changed("web");
    await changed(null);
    expect(bridge.list).toHaveBeenCalledTimes(3);
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    await changed("web");
    expect(bridge.list).toHaveBeenCalledTimes(3);
    hidden.mockRestore();
    await act(async () => document.dispatchEvent(new Event("visibilitychange")));
    expect(bridge.list).toHaveBeenCalledTimes(4);
  });

  it("asks again once the computer the project is on is back", async () => {
    await render(prefixName("1234abcd", "web"));
    await act(async () => bridge.peers!([]));
    expect(pill()).not.toBeNull();
    expect(bridge.list).toHaveBeenCalledTimes(1);
    await act(async () => bridge.peers!([{ slug: "1234abcd", alias: "Studio" }]));
    expect(bridge.list).toHaveBeenCalledTimes(2);
  });

  it("names the computer a connected one's project is on", async () => {
    await render(prefixName("1234abcd", "web"));
    await act(async () => pill()!.click());
    expect(menu()!.textContent).toContain("Studio");
    expect(menu()!.textContent).not.toContain("This Mac");
  });
});

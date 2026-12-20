// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { listeners } = vi.hoisted(() => ({ listeners: new Set<(project: string) => void>() }));
vi.mock("../../bridge/commands", () => ({ ReadMemorySessions: vi.fn() }));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (_event: string, cb: (project: string) => void) => {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
}));
vi.mock("../store/app", () => ({
  useAppStore: (pick: (s: unknown) => unknown) => pick({ projects: [{ name: "web-2", isRemote: false }] }),
}));

import { ReadMemorySessions } from "../../bridge/commands";
import { useMemorySessions } from "./useMemorySessions";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const read = vi.mocked(ReadMemorySessions);
const folder = (...names: string[]) => ({
  exists: true,
  dir: "/sandbox/memory/web",
  sessions: names.map((name) => ({ name, title: name, updatedAt: 1, content: "" })),
});
const saved = (project: string) => act(async () => listeners.forEach((cb) => cb(project)));

let names: string[] = [];
function Probe({ active }: { active: boolean }) {
  names = useMemorySessions("web-2", active).items.map((it) => it.insert);
  return null;
}
const root = createRoot(document.createElement("div"));
const show = (active: boolean) => act(async () => root.render(createElement(Probe, { active })));

beforeEach(() => read.mockReset());
afterEach(() => act(async () => root.render(null)));

describe("useMemorySessions", () => {
  it("lists a session saved while the composer is focused, under its original's name too", async () => {
    read.mockResolvedValue(folder("checkout"));
    await show(true);
    expect(names).toEqual(["checkout"]);

    read.mockResolvedValue(folder("checkout", "search"));
    await saved("docs");
    expect(names).toEqual(["checkout"]);
    await saved("web");
    expect(names).toEqual(["checkout", "search"]);
  });

  it("reads nothing for a composer that isn't focused", async () => {
    await show(false);
    await saved("web-2");
    expect(read).not.toHaveBeenCalled();
  });
});

// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GalleryItem } from "../../gallery/galleryModel";

const h = vi.hoisted(() => ({ opened: [] as unknown[][], mentioned: vi.fn(), failed: vi.fn(), saved: [] as string[] }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", () => ({ CheckAICLIs: async () => ({}) }));
vi.mock("../files/mentionInAgent", async (original) => ({
  ...(await original<typeof import("../files/mentionInAgent")>()),
  mentionAllInAgent: h.mentioned,
}));
vi.mock("../../notifications/toast", () => ({ toast: { error: h.failed, success: vi.fn() } }));
vi.mock("../../terminals", async (original) => ({
  ...(await original<typeof import("../../terminals")>()),
  getProjectTerminals: () => ({
    detailView: "terminal",
    panes: { kind: "leaf", tabs: h.saved.map((historyKey) => ({ historyKey, label: "Old" })) },
  }),
}));
vi.mock("../../store/app", () => {
  const state = {
    projects: [
      {
        name: "web",
        actions: [
          { name: "claude", label: "Claude", cmd: "claude", type: "terminal" },
          { name: "codex", label: "Codex", cmd: "codex", type: "terminal" },
        ],
      },
    ],
    triggerRemoteAction: (...args: unknown[]) => void h.opened.push(args),
  };
  return { useAppStore: Object.assign((pick: (s: typeof state) => unknown) => pick(state), { getState: () => state }) };
});

import { useTerminalTargets } from "../../store/terminalTargets";
import { UseInPromptButton } from "./UseInPromptButton";
import { usePromptWay } from "./usePromptWay";

const hero = { kind: "image", path: "/work/web/hero.png", project: "web" } as unknown as GalleryItem;
const tab = (id: string, historyKey = id) => ({ id, label: "Claude", emoji: "", historyKey, agent: "claude" });
const used = vi.fn();

function Foot() {
  return <UseInPromptButton way={usePromptWay([hero], "web", (p) => p)} onUsed={used} />;
}

let root: Root;
let host: HTMLDivElement;
const flush = () => act(async () => {});
const text = () => document.body.textContent;
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name || b.getAttribute("aria-label") === name);
const press = (name: string) => act(async () => button(name)!.click());
const tabs = (...list: ReturnType<typeof tab>[]) =>
  act(async () => useTerminalTargets.setState({ byProject: { web: list } }));

beforeEach(async () => {
  window.localStorage.clear();
  h.opened.length = 0;
  h.saved.length = 0;
  for (const fn of [h.mentioned, h.failed, used]) fn.mockClear();
  useTerminalTargets.setState({ byProject: {} });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root.render(<Foot />));
  await flush();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("Use in prompt", () => {
  it("goes to the open tab, as it says", async () => {
    await tabs(tab("t1"));
    expect(text()).toBe("Use in promptAdds @hero.png to the agent’s message box in web.");
    await press("Use in prompt");
    expect(h.mentioned).toHaveBeenCalledWith("web", tab("t1"), ["/work/web/hero.png"], true);
    expect(h.opened).toEqual([]);
  });

  it("starts an agent with the file in its message box when no tab is open", async () => {
    expect(text()).toContain("Starts Claude in web with @hero.png in its message box.");
    await press("Use in a new Claude tab");
    expect(used).toHaveBeenCalledTimes(1);
    expect(h.opened).toEqual([["web", "claude", {}, true, { prompt: undefined, focus: true }]]);
    expect(h.mentioned).not.toHaveBeenCalled();
    await tabs(tab("new"));
    expect(h.mentioned).toHaveBeenCalledWith("web", tab("new"), ["/work/web/hero.png"], true);
  });

  it("leaves alone the tabs a project brings back as it opens", async () => {
    h.saved.push("old");
    await press("Use in a new Claude tab");
    await tabs(tab("t1", "old"));
    expect(h.mentioned).not.toHaveBeenCalled();
    await tabs(tab("t1", "old"), tab("t2"));
    expect(h.mentioned).toHaveBeenCalledWith("web", tab("t2"), ["/work/web/hero.png"], true);
  });

  it("starts another agent when asked to, and remembers it", async () => {
    await press("Choose another agent to start");
    await press("Codex");
    expect(h.opened).toEqual([]);
    expect(button("Use in a new Codex tab")).toBeDefined();
    act(() => root.render(null));
    act(() => root.render(<Foot />));
    await press("Use in a new Codex tab");
    expect(h.opened[0][1]).toBe("codex");
  });
});

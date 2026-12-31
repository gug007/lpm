// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  saved: [] as unknown[][],
  live: false,
  inserted: [] as unknown[][],
  opened: [] as unknown[][],
  focused: [] as unknown[][],
  boxOpen: vi.fn(),
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", () => ({}));
vi.mock("../../savePicture", () => ({
  savePicture: async (id: string, image: string) => {
    h.saved.push([id, image]);
    return image === "bad" ? null : `/tmp/${image}.png`;
  },
}));
vi.mock("../../store/composerDrafts", () => ({
  insertComposerText: (...args: unknown[]) => {
    h.inserted.push(args);
    return h.live;
  },
}));
vi.mock("../../store/composer", () => ({ useComposerStore: { getState: () => ({ setOpen: h.boxOpen }) } }));
vi.mock("../../store/app", () => ({
  useAppStore: {
    getState: () => ({
      projects: [
        {
          name: "shop",
          actions: [
            { name: "claude", label: "Claude", cmd: "claude", type: "terminal" },
            { name: "review", label: "Codex review", cmd: "codex", type: "terminal", inputs: [{ key: "branch" }] },
            { name: "codex", label: "Codex", cmd: "codex", type: "terminal" },
          ],
        },
        { name: "bare", actions: [] },
      ],
      focusProjectTerminal: (...args: unknown[]) => void h.focused.push(args),
      triggerRemoteAction: (...args: unknown[]) => void h.opened.push(args),
    }),
  },
}));

import { saveFixPick } from "../../ciFix";
import { useTerminalTargets, type TerminalTargetInfo } from "../../store/terminalTargets";
import type { BrowserPick } from "./pickPrompt";
import { pickStarts } from "./pickStarts";
import { pickDestinations } from "./pickTarget";
import { sendPicksToAgent } from "./sendPickToAgent";

const pick = (tag: string, image: string | null): BrowserPick => ({
  kind: "element",
  url: "http://localhost:3000/cart",
  title: "Cart",
  tag,
  selector: null,
  text: null,
  html: null,
  component: null,
  rect: { x: 0, y: 0, width: 10, height: 10 },
  viewport: { width: 800, height: 600, scrollX: 0, scrollY: 0 },
  image,
});
const claude: TerminalTargetInfo = { id: "t1", label: "Claude", emoji: "", historyKey: "k1", agent: "claude" };
const to = (tabs: TerminalTargetInfo[]) => pickDestinations(tabs, undefined, null, pickStarts("shop", {})).target!;

beforeEach(() => {
  for (const list of [h.saved, h.inserted, h.opened, h.focused]) list.length = 0;
  h.live = false;
  h.boxOpen.mockClear();
  window.localStorage.clear();
  useTerminalTargets.setState({ byProject: {} });
});

describe("sendPicksToAgent", () => {
  it("adds several as one insertion, each with the picture it could save", async () => {
    h.live = true;
    const sent = await sendPicksToAgent("shop", [pick("a", "one"), pick("b", "bad"), pick("i", "two")], to([claude]));
    expect(sent).toEqual({ unpictured: 1 });
    expect(h.inserted).toHaveLength(1);
    const [id, key, text, block, images] = h.inserted[0];
    expect([id, key, block, images]).toEqual(["t1", "k1", true, { "1": "/tmp/one.png", "3": "/tmp/two.png" }]);
    expect(String(text).match(/^(\[Image #\d\]|\d\. Element)/gm)).toEqual([
      "[Image #1]",
      "1. Element",
      "2. Element",
      "[Image #3]",
      "3. Element",
    ]);
    expect(h.focused).toEqual([]);
  });

  it("brings an input that isn't on screen into view", async () => {
    await sendPicksToAgent("shop", [pick("a", null)], to([claude]));
    expect(h.boxOpen).toHaveBeenCalledWith(true);
    expect(h.focused).toEqual([["shop", "t1"]]);
  });

  it("starts an agent with nothing asked of it, and adds the pick once its tab is there", async () => {
    const sending = sendPicksToAgent("shop", [pick("a", "one")], to([]));
    expect(h.opened).toEqual([["shop", "claude", {}, true, { prompt: undefined, focus: true }]]);
    expect(h.inserted).toEqual([]);
    useTerminalTargets.getState().setProjectTargets("other", [{ ...claude, id: "x" }]);
    useTerminalTargets.getState().setProjectTargets("shop", [{ ...claude, id: "new", historyKey: "k9" }]);
    expect(await sending).toEqual({ unpictured: 0 });
    expect(h.saved).toEqual([["new", "one"]]);
    expect(h.inserted[0].slice(0, 2)).toEqual(["new", "k9"]);
  });

  it("gives up when no tab opens", async () => {
    vi.useFakeTimers();
    const sending = sendPicksToAgent("shop", [pick("a", "one")], to([]));
    vi.advanceTimersByTime(30_000);
    vi.useRealTimers();
    expect(await sending).toBeNull();
    expect(h.inserted).toEqual([]);
  });
});

describe("pickStarts", () => {
  const ids = (project: string, installed = {}) => pickStarts(project, installed).map((o) => o.id);

  it("offers the project's agents that open without asking something, the last one used first", () => {
    expect(ids("shop")).toEqual(["claude", "codex"]);
    saveFixPick({ id: "codex", label: "Codex", agent: "codex" });
    expect(ids("shop")).toEqual(["codex", "claude"]);
  });

  it("offers the installed agents to a project with none of its own", () => {
    expect(ids("bare", { claude: false })).not.toContain("claude");
    expect(ids("bare", { claude: false })).toContain("codex");
  });
});

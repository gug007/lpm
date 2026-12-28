// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExpandedCommand } from "../lpmCommands";

const mocks = vi.hoisted(() => ({
  expand: vi.fn(),
  add: vi.fn(),
  save: vi.fn(),
  record: vi.fn(),
  send: vi.fn((..._args: unknown[]) => true),
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() }),
}));
vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: () => {},
  EventsEmit: () => {},
  EventsOn: () => () => {},
  OnFileDrop: () => {},
  OnFileDropOff: () => {},
}));
vi.mock("../../bridge/commands", async (importOriginal) => {
  const names = Object.keys(await importOriginal<Record<string, unknown>>());
  const list = {
    global: { folders: [], commands: [] },
    project: {
      folders: [],
      commands: [{ name: "fix-ticket", folder: null, description: "", body: "Fix ticket {{ticket}}", scope: "project", argumentHint: "<ticket>" }],
    },
    projectError: null,
  };
  return {
    ...Object.fromEntries(names.map((name) => [name, async () => null])),
    ListAgentCommands: async () => [],
    ListLpmCommands: async () => list,
    ExpandLpmCommand: mocks.expand,
    SendLaterAdd: mocks.add,
    SendLaterSave: mocks.save,
  };
});
vi.mock("../notifications/toast", () => ({ toast: mocks.toast }));
vi.mock("../store/messageHistory", async (original) => ({ ...(await original<object>()), recordMessage: mocks.record }));
vi.mock("../store/terminalTargets", async (original) => ({ ...(await original<object>()), sendToTerminal: mocks.send }));

import { editScheduled } from "../sendLater/actions";
import { useSendLater, type ScheduledPrompt } from "../store/sendLater";
import { useTerminalTargets } from "../store/terminalTargets";
import { mountComposer, TERMINAL } from "./mountComposer";

const RUN = "/fix-ticket ABC-1";
const FILLED = "Fix ticket ABC-1 on branch main";
const full = (text: string): ExpandedCommand => ({ text, missing: [] });

let box: Awaited<ReturnType<typeof mountComposer>>;
const mount = (text = RUN, overrides: Parameters<typeof mountComposer>[0] = {}) =>
  mountComposer({ launchCmd: "codex", agent: "Codex", ...overrides }, { text }).then((mounted) => (box = mounted));
const named = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith(label));
const pick = async (label: string) => {
  await box.click(box.button("More send options"));
  await box.click(named(label));
};
const queued = () => mocks.add.mock.calls.map(([prompt]) => prompt.text);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.expand.mockResolvedValue(full(FILLED));
  mocks.add.mockImplementation(async (prompt: object) => ({ id: "q1", ...prompt }));
  mocks.save.mockImplementation(async (id: string, text: string) => ({ id, text }));
  useSendLater.setState({ items: [], loaded: true, sender: true });
});
afterEach(() => box.unmount());

describe("a skill typed as /name", () => {
  it("goes out worked out, for the agent here", async () => {
    await mount();
    await box.press("Enter");
    expect(mocks.expand).toHaveBeenCalledWith("web", "fix-ticket", "ABC-1", "codex");
    expect(box.sent).toEqual([FILLED]);
  });

  it("waits for the agent worked out, with Send when done", async () => {
    await mount();
    await pick("Send when done");
    expect(queued()).toEqual([FILLED]);
    expect(box.prompt().text).toBe("");
  });

  it("waits for its time worked out, with Send later", async () => {
    await mount();
    await box.press("Enter", { altKey: true });
    await box.click(named("Schedule for"));
    expect(queued()).toEqual([FILLED]);
  });

  it("isn't queued while a value is missing: its prompt goes in the box to finish", async () => {
    mocks.expand.mockResolvedValue({ text: "Fix ticket {{ticket}}", missing: ["ticket"] });
    await mount("/fix-ticket");
    await pick("Send when done");
    expect(queued()).toEqual([]);
    expect(box.prompt().text).toBe("Fix ticket {{ticket}}");
    expect(mocks.toast.info).toHaveBeenCalledWith("Fill in {{ticket}}, then send.");
  });

  it("stays as typed when it couldn't be worked out", async () => {
    mocks.expand.mockRejectedValue("offline");
    await mount();
    await pick("Send when done");
    expect(queued()).toEqual([]);
    expect(box.prompt().text).toBe(RUN);
  });

  it("saves worked out over a scheduled prompt", async () => {
    const item = { id: "p1", projectName: "web", historyKey: TERMINAL, terminalLabel: "Codex", agent: "codex", text: RUN, images: {}, dueAt: Date.now() + 3_600_000, createdAt: 1, state: "scheduled", kind: "time", force: false, repeatMs: 0 } as ScheduledPrompt;
    useSendLater.setState({ items: [item] });
    await mount("");
    await act(async () => editScheduled(item));
    await box.press("Enter");
    expect(mocks.save).toHaveBeenCalledWith("p1", FILLED, {});
  });

  it("starts a fork worked out", async () => {
    const onFork = vi.fn(async () => ({ id: "t9", label: "Codex (fork)", historyKey: "hk-9" }));
    await mount(RUN, { canFork: true, onFork });
    await pick("Send in a fork");
    expect(onFork).toHaveBeenCalledWith(FILLED);
  });
});

describe("a skill sent to other tabs", () => {
  const tab = (id: string, label: string, agent?: string) => ({ id, label, emoji: "", historyKey: `hk-${id}`, agent });
  const here = { web: [tab(TERMINAL, "Codex", "codex"), tab("t2", "Claude", "claude"), tab("t3", "Shell")] };
  const tickAll = async () => {
    for (const tick of document.querySelectorAll<HTMLInputElement>("[role=dialog] input[type=checkbox]")) await box.click(tick);
  };
  const went = () => mocks.send.mock.calls.map(([project, id, text]) => [project, id, text]);

  it("is worked out for each tab's own agent, and goes as typed to a plain terminal", async () => {
    mocks.expand.mockImplementation(async (_project, _name, _args, cli) => full(cli === "claude" ? RUN : FILLED));
    useTerminalTargets.setState({ byProject: here });
    await mount();
    await pick("Send to another tab");
    await tickAll();
    await box.click(named("Send to 2 tabs"));
    expect(mocks.expand.mock.calls).toEqual([["web", "fix-ticket", "ABC-1", "claude"]]);
    expect(went()).toEqual([["web", "t2", RUN], ["web", "t3", RUN]]);
  });

  it("goes as its prompt to another project, which may not have it", async () => {
    useTerminalTargets.setState({ byProject: { web: here.web.slice(0, 1), api: [tab("t5", "Claude", "claude"), tab("t6", "Codex", "codex")] } });
    await mount();
    await pick("Send to another tab");
    await tickAll();
    await box.click(named("Send to 2 tabs"));
    expect(mocks.expand.mock.calls.map((call) => call[3])).toEqual([undefined, undefined]);
    expect(went()).toEqual([["api", "t5", FILLED], ["api", "t6", FILLED]]);
  });

  it("goes nowhere while a value is missing", async () => {
    mocks.expand.mockResolvedValue({ text: "Fix ticket {{ticket}}", missing: ["ticket"] });
    useTerminalTargets.setState({ byProject: here });
    await mount("/fix-ticket");
    await pick("Send to another tab");
    await tickAll();
    await box.click(named("Send to 2 tabs"));
    expect(went()).toEqual([]);
    expect(document.querySelector("[role=dialog]")).toBeNull();
    expect(box.prompt().text).toBe("Fix ticket {{ticket}}");
    expect(mocks.toast.info).toHaveBeenCalledTimes(1);
  });
});

describe("words typed while a skill is worked out", () => {
  const hold = () => {
    let settle!: (value: ExpandedCommand) => void;
    mocks.expand.mockReturnValue(new Promise((resolve) => (settle = resolve)));
    return (value: ExpandedCommand) => act(async () => settle(value));
  };

  it("stay in the box once it has gone", async () => {
    const settle = hold();
    await mount();
    await box.press("Enter");
    await box.type(" then run the tests");
    await box.press("Enter");
    await settle(full(FILLED));
    expect(mocks.expand).toHaveBeenCalledTimes(1);
    expect(box.sent).toEqual([FILLED]);
    expect(box.prompt().text).toBe("then run the tests");
  });

  it("stay after a prompt left to finish by hand", async () => {
    const settle = hold();
    await mount("/fix-ticket");
    await box.press("Enter");
    await box.type(" and run the tests");
    await settle({ text: "Fix ticket {{ticket}}", missing: ["ticket"] });
    expect(box.sent).toEqual([]);
    expect(box.prompt().text).toBe("Fix ticket {{ticket}} and run the tests");
  });
});
